import type { ServerResponse } from "node:http";
import { parseLibraryImport } from "../../src/domain/tracker/import.js";
import {
  isLibraryAnimeId,
  LIBRARY_WRITE_MAX_BYTES,
  LIBRARY_WRITE_MAX_ITEMS
} from "../../src/domain/tracker/libraryWriteLimits.js";
import { toTrackedAnimeRow } from "../../src/services/supabase/trackedAnimeRow.js";
import {
  ApiError,
  enforceAuthRateLimit,
  readJson,
  requireMethod,
  requireSameOrigin,
  sendError,
  sendJson,
  type ApiRequest
} from "../_lib/http.js";
import { authenticateRequest } from "../_lib/supabase.js";

const DEFAULT_LIBRARY_PAGE_SIZE = 250;
const MAX_LIBRARY_PAGE_SIZE = 500;
const INITIAL_LIBRARY_REVISION = "0";

function boundedInteger(value: string | null, fallback: number, maximum: number) {
  if (value === null) return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 0) return fallback;
  return Math.min(parsed, maximum);
}

export default async function handler(
  request: ApiRequest,
  response: ServerResponse
) {
  try {
    requireMethod(request, ["GET", "PUT", "DELETE"]);
    if (request.method !== "GET") requireSameOrigin(request);
    const auth = await authenticateRequest(request, response);

    if (request.method === "GET") {
      const url = new URL(request.url ?? "/api/library", "http://localhost");
      const offset = boundedInteger(
        url.searchParams.get("offset"),
        0,
        Number.MAX_SAFE_INTEGER
      );
      const limit = Math.max(
        1,
        boundedInteger(
          url.searchParams.get("limit"),
          DEFAULT_LIBRARY_PAGE_SIZE,
          MAX_LIBRARY_PAGE_SIZE
        )
      );
      const knownRevision = url.searchParams.get("revision");
      let revision: string | undefined;
      if (offset === 0 && knownRevision !== null) {
        // Capture the revision before reading any pages so a concurrent write
        // will invalidate this snapshot at its next check.
        const { data, error } = await auth.client
          .from("library_revisions")
          .select("revision")
          .eq("user_id", auth.user.id)
          .maybeSingle();
        // Older database schemas can continue serving library pages.
        if (!error) {
          revision = data?.revision ?? INITIAL_LIBRARY_REVISION;
          if (revision === knownRevision) {
            sendJson(response, 200, { unchanged: true, revision });
            return;
          }
        }
      }
      const { data, error, count } = await auth.client
        .from("tracked_anime")
        .select("item", offset === 0 ? { count: "exact" } : undefined)
        .eq("user_id", auth.user.id)
        .order("updated_at", { ascending: false })
        .order("anime_id", { ascending: true })
        .range(offset, offset + limit - 1);
      if (error) {
        throw new ApiError(502, "Cloud library could not be loaded.");
      }
      const items = (data ?? []).map(({ item }) => {
        // Omit retired list memberships when reading older library records.
        delete item.customLists;
        return item;
      });
      const total =
        count ??
        (items.length < limit
          ? offset + items.length
          : offset + items.length + 1);
      const nextOffset =
        offset + items.length < total ? offset + items.length : undefined;
      sendJson(response, 200, { items, total, nextOffset, revision });
      return;
    }

    await enforceAuthRateLimit(request, "library-write", {
      limit: 60,
      ipLimit: 180,
      windowSeconds: 60,
      subject: auth.user.id
    });
    const body = await readJson(request, LIBRARY_WRITE_MAX_BYTES);
    const property = request.method === "DELETE" ? "animeIds" : "items";
    const source = Array.isArray(body)
      ? body
      : typeof body === "object" && body !== null
        ? (body as Record<string, unknown>)[property]
        : undefined;
    if (Array.isArray(source) && source.length > LIBRARY_WRITE_MAX_ITEMS) {
      throw new ApiError(413, `Cloud sync batches cannot exceed ${LIBRARY_WRITE_MAX_ITEMS} items.`);
    }
    if (request.method === "DELETE") {
      if (!Array.isArray(source) || !source.length || !source.every(isLibraryAnimeId)) {
        throw new ApiError(400, "Anime IDs are invalid.");
      }
      const { error } = await auth.client
        .from("tracked_anime")
        .delete()
        .eq("user_id", auth.user.id)
        .in("anime_id", source);
      if (error) throw new ApiError(502, "Cloud library could not be updated.");
      sendJson(response, 200, { removed: source.length });
      return;
    }

    const items = parseLibraryImport(body);
    const { error } = await auth.client
      .from("tracked_anime")
      .upsert(
        items.map((item) => toTrackedAnimeRow(auth.user.id, item)),
        { onConflict: "user_id,anime_id" }
      );
    if (error?.code === "P0001" && error.message === "Library can hold at most 5,000 titles.") {
      throw new ApiError(409, error.message);
    }
    if (error) throw new ApiError(502, "Cloud library could not be saved.");
    sendJson(response, 200, { saved: items.length });
  } catch (error) {
    sendError(response, error);
  }
}
