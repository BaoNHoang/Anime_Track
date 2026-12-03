import { beforeEach, afterEach, expect, it, vi } from "vitest";
import type { TrackedAnime } from "../../domain/tracker/types";
const mocks = vi.hoisted(() => ({ upsertBatch: vi.fn(), removeBatch: vi.fn() }));
vi.mock("../supabase/trackerCloudRepository", () => ({ trackerCloudRepository: mocks }));
import { libraryOutbox } from "./libraryOutbox";
const item: TrackedAnime = {
  anime: { id: 1, title: "Example", imageUrl: "", largeImageUrl: "", synopsis: "", status: "Currently Airing",
    type: "TV", genres: [], studios: [], url: "" },
  status: "watching", progress: 1, notes: "", addedAt: "2026-09-01T00:00:00Z", updatedAt: "2026-09-01T00:00:00Z"
};
beforeEach(() => {
  const storage = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key)
  });
  vi.stubGlobal("navigator", { onLine: true });
  mocks.upsertBatch.mockReset().mockImplementation(async (items: TrackedAnime[]) => items.length);
  mocks.removeBatch.mockReset().mockImplementation(async (ids: number[]) => ids.length);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
it("keeps account edits and deletions isolated and restores them over server data", () => {
  libraryOutbox.record("a", [], [item]);
  expect(libraryOutbox.overlay("b", [])).toEqual([]);
  expect(libraryOutbox.overlay("a", [])[0]).toMatchObject(item);
  libraryOutbox.record("a", [item], []);
  expect(libraryOutbox.overlay("a", [item])).toEqual([]);
});
it("retains failed writes and retries only for the matching account", async () => {
  libraryOutbox.record("a", [], [item]);
  mocks.upsertBatch.mockRejectedValueOnce(new Error("Offline"));
  await expect(libraryOutbox.flush("a", () => true)).rejects.toThrow("Offline");
  expect(libraryOutbox.overlay("a", [])).toHaveLength(1);
  await expect(libraryOutbox.flush("a", () => false)).rejects.toThrow();
  expect(mocks.upsertBatch).toHaveBeenCalledTimes(1);
  await libraryOutbox.flush("a", () => true);
  expect(libraryOutbox.overlay("a", [])).toEqual([]);
});

it("flushes 1,000 queued edits in ten requests", async () => {
  vi.useFakeTimers();
  const items = Array.from({ length: 1000 }, (_, index) => ({
    ...item, anime: { ...item.anime, id: index + 1 }
  }));
  libraryOutbox.record("a", [], items);
  const sync = libraryOutbox.flush("a", () => true);

  await vi.runAllTimersAsync();
  await sync;

  expect(mocks.upsertBatch).toHaveBeenCalledTimes(10);
  expect(mocks.upsertBatch.mock.calls.every(([batch, owner]) => batch.length === 100 && owner === "a")).toBe(true);
  expect(libraryOutbox.overlay("a", [])).toEqual([]);
});

it("clears confirmed deletions and retains newer and unconfirmed edits", async () => {
  vi.useFakeTimers();
  const removed = { ...item, anime: { ...item.anime, id: 2 } };
  const added = { ...item, anime: { ...item.anime, id: 3 } };
  const updated = { ...item, progress: 2 };
  libraryOutbox.record("a", [removed], [item, added]);
  mocks.upsertBatch
    .mockImplementationOnce(async () => {
      libraryOutbox.record("a", [item, added], [updated, added]);
      return 1; // The byte limit let only the first title go out.
    })
    .mockRejectedValueOnce(new Error("Offline"));
  const sync = expect(libraryOutbox.flush("a", () => true)).rejects.toThrow("Offline");

  await vi.runAllTimersAsync();
  await sync;

  expect(mocks.removeBatch.mock.calls).toEqual([[[2], "a"]]);
  expect(libraryOutbox.overlay("a", [])).toMatchObject([updated, added]);
  expect(libraryOutbox.overlay("a", [removed])).toHaveLength(3);
});
