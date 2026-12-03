import { parseLibraryImport } from "../../domain/tracker/import";
import { isLibraryAnimeId, LIBRARY_WRITE_MAX_ITEMS } from "../../domain/tracker/libraryWriteLimits";
import type { TrackedAnime } from "../../domain/tracker/types";
import { trackerCloudRepository } from "../supabase/trackerCloudRepository";

interface Change { id: number; item?: TrackedAnime; revision: string }
// Leave old queues on disk without replaying records made before account-bound reads.
const key = (owner: string) => `banime:library-outbox:v2:${owner}`;
const flights = new Map<string, Promise<void>>();
const WRITE_INTERVAL_MS = 1100;

function read(owner: string): Change[] {
  const value: unknown = JSON.parse(localStorage.getItem(key(owner)) ?? "[]");
  if (!Array.isArray(value) || value.length > 5000) throw new Error("Offline changes could not be read.");
  return value.map((entry: Change) => {
    if (!entry || !isLibraryAnimeId(entry.id) || typeof entry.revision !== "string") {
      throw new Error("Invalid offline change.");
    }
    return entry;
  });
}

function restoreItem(entry: Change): TrackedAnime {
  const [item] = parseLibraryImport([entry.item]);
  if (item.anime.id !== entry.id) throw new Error("Invalid offline change.");
  return item;
}

export const libraryOutbox = {
  record(owner: string, before: TrackedAnime[], after: TrackedAnime[]) {
    const pending = new Map(read(owner).map((entry) => [entry.id, entry]));
    const previous = new Map(before.map((item) => [item.anime.id, item]));
    const next = new Map(after.map((item) => [item.anime.id, item]));
    for (const item of after) if (previous.get(item.anime.id) !== item) {
      pending.set(item.anime.id, { id: item.anime.id, item, revision: crypto.randomUUID() });
    }
    for (const item of before) if (!next.has(item.anime.id)) {
      pending.set(item.anime.id, { id: item.anime.id, revision: crypto.randomUUID() });
    }
    localStorage.setItem(key(owner), JSON.stringify([...pending.values()]));
  },
  overlay(owner: string, items: TrackedAnime[]) {
    const result = new Map(items.map((item) => [item.anime.id, item]));
    for (const entry of read(owner)) {
      if (entry.item) result.set(entry.id, restoreItem(entry));
      else result.delete(entry.id);
    }
    return [...result.values()];
  },
  flush(owner: string, isCurrent: () => boolean): Promise<void> {
    const existing = flights.get(owner);
    if (existing) return existing;
    const flight = (async () => {
      while (navigator.onLine && isCurrent()) {
        const pending = read(owner);
        if (!pending.length) return;
        // Free slots before uploading additions to a full library.
        const deletions = pending.filter(({ item }) => !item).slice(0, LIBRARY_WRITE_MAX_ITEMS);
        const batch = deletions.length ? deletions : pending.slice(0, LIBRARY_WRITE_MAX_ITEMS);
        const confirmed = deletions.length
          ? await trackerCloudRepository.removeBatch(batch.map(({ id }) => id), owner)
          : await trackerCloudRepository.upsertBatch(batch.map(restoreItem), owner);
        const revisions = new Map(batch.slice(0, confirmed).map(({ id, revision }) => [id, revision]));
        // Acknowledgments only clear the revisions included in this request.
        localStorage.setItem(key(owner), JSON.stringify(
          read(owner).filter(({ id, revision }) => revisions.get(id) !== revision)
        ));
        if (read(owner).length) await new Promise((resolve) => setTimeout(resolve, WRITE_INTERVAL_MS));
      }
      if (read(owner).length) throw new Error("Offline changes saved on this device. Reconnect to sync.");
    })().finally(() => flights.delete(owner));
    flights.set(owner, flight);
    return flight;
  }
};
