import { afterEach, describe, expect, it, vi } from "vitest";
import { LIBRARY_WRITE_MAX_BYTES } from "../../domain/tracker/libraryWriteLimits";
import type { TrackedAnime } from "../../domain/tracker/types";
import { trackerCloudRepository } from "./trackerCloudRepository";

describe("trackerCloudRepository", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("replaces a non-JSON server error with actionable sync guidance", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response("A server error occurred", {
          status: 500,
          headers: { "Content-Type": "text/html" }
        })
      )
    );

    await expect(trackerCloudRepository.readLibrary("user-a")).rejects.toThrow(
      "Cloud sync is temporarily unavailable. Try again shortly."
    );
  });

  it("loads a changed cloud library in bounded pages and keeps the first page revision", async () => {
    const firstItems = Array.from({ length: 250 }, (_, index) => ({
      anime: { id: index + 1 }
    }));
    const fetchMock = vi.fn().mockImplementation((input: string) => {
      const offset = new URL(input, "https://banime.test").searchParams.get(
        "offset"
      );
      const body =
        offset === "0"
          ? { items: firstItems, total: 251, nextOffset: 250, revision: "new" }
          : { items: [{ anime: { id: 251 } }], total: 251 };
      return Promise.resolve(
        new Response(JSON.stringify(body), {
          status: 200,
          headers: { "Content-Type": "application/json" }
        })
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    const { items, revision } = await trackerCloudRepository.readLibrary("user-a", "old");

    expect(items).toHaveLength(251);
    expect(revision).toBe("new");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0][0]).toContain("revision=old");
    expect(fetchMock.mock.calls[1][0]).toContain("offset=250");
    expect(fetchMock.mock.calls[1][0]).not.toContain("revision=");
    for (const [, options] of fetchMock.mock.calls) {
      expect(options.headers["X-Banime-User"]).toBe("user-a");
    }
  });

  it("reuses the cached library when the account revision matches", async () => {
    const fetchMock = vi.fn(async () => Response.json({ unchanged: true, revision: "current" }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(trackerCloudRepository.readLibrary("user-a", "current"))
      .resolves.toEqual({ revision: "current" });
    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
      expect.stringContaining("revision=current"),
      expect.objectContaining({ headers: { "X-Banime-User": "user-a" } })
    );
  });

  it("loads the compact profile summary separately", async () => {
    const summary = {
      stats: {
        total: 2000,
        watching: 10,
        completed: 1900,
        episodesWatched: 24000,
        daysWatched: 400
      },
      recentItems: [],
      favoriteGenres: [],
      airingItems: []
    };
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ summary }), {
          status: 200,
          headers: { "Content-Type": "application/json" }
        })
      )
    );

    await expect(trackerCloudRepository.getProfileSummary("user-a")).resolves.toEqual(
      summary
    );
  });

  it("binds writes to the expected user and caps each upsert by item count", async () => {
    const fetchMock = vi.fn(async (_path: string, options: RequestInit) =>
      Response.json({ saved: JSON.parse(String(options.body)).items.length }));
    vi.stubGlobal("fetch", fetchMock);
    const items = Array.from({ length: 201 }, (_, index) => ({
      anime: { id: index + 1 }
    })) as TrackedAnime[];

    await expect(trackerCloudRepository.upsertBatch(items, "user-a")).resolves.toBe(100);

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock.mock.calls[0][1].headers).toMatchObject({ "X-Banime-User": "user-a" });
    expect(JSON.parse(String(fetchMock.mock.calls[0][1].body)).items).toEqual(items.slice(0, 100));
  });

  it("counts UTF-8 bytes including the request envelope before sending", async () => {
    const fetchMock = vi.fn(async (_path: string, options: RequestInit) =>
      Response.json({ saved: JSON.parse(String(options.body)).items.length }));
    vi.stubGlobal("fetch", fetchMock);
    const items = Array.from({ length: 70 }, (_, index) => ({
      anime: { id: index + 1, synopsis: "日".repeat(3_000) }
    })) as TrackedAnime[];

    const saved = await trackerCloudRepository.upsertBatch(items, "user-a");

    expect(saved).toBeGreaterThan(0);
    expect(saved).toBeLessThan(items.length);
    const body = String(fetchMock.mock.calls[0][1].body);
    expect(new Blob([body]).size).toBeLessThanOrEqual(LIBRARY_WRITE_MAX_BYTES);
    expect(new Blob([JSON.stringify({ items: items.slice(0, saved + 1) })]).size)
      .toBeGreaterThan(LIBRARY_WRITE_MAX_BYTES);
  });

  it("requires confirmation of the full atomic batch", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ removed: 1 })));

    await expect(trackerCloudRepository.removeBatch([1, 2], "user-a"))
      .rejects.toThrow("could not confirm the removed titles");
  });
});
