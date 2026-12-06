import type { TrackedAnime } from "../../domain/tracker/types";
import type { ProfileSummary } from "../../domain/tracker/profileSummary";
import { LIBRARY_WRITE_MAX_BYTES, LIBRARY_WRITE_MAX_ITEMS } from "../../domain/tracker/libraryWriteLimits";

const LIBRARY_PAGE_SIZE = 250;
const utf8 = new TextEncoder();

interface CloudLibraryPage {
  items: TrackedAnime[];
  total: number;
  nextOffset?: number;
}

interface CloudLibraryRead {
  // When the revision matches, keep the existing items, including local edits.
  items?: TrackedAnime[];
  revision?: string;
}

function libraryPagePath(offset: number, revision?: string) {
  const query = new URLSearchParams({
    offset: String(offset),
    limit: String(LIBRARY_PAGE_SIZE)
  });
  if (revision !== undefined) query.set("revision", revision);
  return `/api/library?${query}`;
}

async function cloudRequest<T>(
  path: string,
  options: { method?: string; body?: string; expectedUserId?: string } = {}
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method: options.method ?? "GET",
      credentials: "same-origin",
      signal: AbortSignal.timeout(15000),
      headers: {
        ...(options.body === undefined
          ? {}
          : { "Content-Type": "application/json" }),
        ...(options.expectedUserId
          ? { "X-Banime-User": options.expectedUserId }
          : {})
      },
      body: options.body
    });
  } catch {
    throw new Error("Cloud sync could not be reached. Try again shortly.");
  }

  const responseText = await response.text();
  let data: T & { error?: string };
  try {
    data = responseText
      ? (JSON.parse(responseText) as T & { error?: string })
      : ({} as T & { error?: string });
  } catch {
    throw new Error("Cloud sync is temporarily unavailable. Try again shortly.");
  }
  if (!response.ok) {
    throw new Error(data.error ?? "Cloud sync failed.");
  }
  return data;
}

export const trackerCloudRepository = {
  async readLibrary(expectedUserId: string, knownRevision = ""): Promise<CloudLibraryRead> {
    const firstPage = await cloudRequest<
      (CloudLibraryPage & { revision?: string; unchanged?: false }) |
      { unchanged: true; revision: string }
    >(libraryPagePath(0, knownRevision), { expectedUserId });
    const { revision } = firstPage;
    if (firstPage.unchanged && knownRevision && revision === knownRevision) return { revision };
    if (firstPage.unchanged || !Array.isArray(firstPage.items)) {
      throw new Error("Cloud sync could not verify the library. Try again shortly.");
    }
    if (!firstPage.nextOffset) return { items: firstPage.items, revision };

    const offsets: number[] = [];
    for (
      let offset = firstPage.nextOffset;
      offset < firstPage.total;
      offset += LIBRARY_PAGE_SIZE
    ) {
      offsets.push(offset);
    }

    const pages: CloudLibraryPage[] = [];
    for (let index = 0; index < offsets.length; index += 4) {
      const batch = offsets.slice(index, index + 4);
      pages.push(
        ...(await Promise.all(
          batch.map((offset) => cloudRequest<CloudLibraryPage>(libraryPagePath(offset), { expectedUserId }))
        ))
      );
    }
    return { items: [firstPage, ...pages].flatMap((page) => page.items), revision };
  },

  async getProfileSummary(expectedUserId: string): Promise<ProfileSummary> {
    const result = await cloudRequest<{ summary: ProfileSummary }>(
      "/api/library/summary", { expectedUserId }
    );
    return result.summary;
  },

  async upsertBatch(items: TrackedAnime[], expectedUserId: string): Promise<number> {
    if (!items.length) return 0;
    const prefix = '{"items":[';
    const suffix = "]}";
    const entries: string[] = [];
    let bytes = prefix.length + suffix.length;
    for (const item of items.slice(0, LIBRARY_WRITE_MAX_ITEMS)) {
      const json = JSON.stringify(item);
      const entryBytes = utf8.encode(json).length + (entries.length ? 1 : 0);
      if (bytes + entryBytes > LIBRARY_WRITE_MAX_BYTES) break;
      entries.push(json);
      bytes += entryBytes;
    }
    if (!entries.length) throw new Error("A library edit is too large to sync.");
    const { saved } = await cloudRequest<{ saved: number }>("/api/library", {
      method: "PUT",
      body: prefix + entries.join(",") + suffix,
      expectedUserId
    });
    if (saved !== entries.length) throw new Error("Cloud sync could not confirm the saved edits.");
    return saved;
  },

  async removeBatch(animeIds: number[], expectedUserId: string): Promise<number> {
    const batch = animeIds.slice(0, LIBRARY_WRITE_MAX_ITEMS);
    if (!batch.length) return 0;
    const { removed } = await cloudRequest<{ removed: number }>("/api/library", {
      method: "DELETE",
      body: JSON.stringify({ animeIds: batch }),
      expectedUserId
    });
    if (removed !== batch.length) throw new Error("Cloud sync could not confirm the removed titles.");
    return removed;
  }
};
