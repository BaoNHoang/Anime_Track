import { describe, expect, it, vi } from "vitest";
import type { ApiRequest } from "../../api/_lib/http";

const mocks = vi.hoisted(() => ({
  authenticateRequest: vi.fn()
}));

vi.mock("../../api/_lib/supabase.js", () => ({
  authenticateRequest: mocks.authenticateRequest
}));

import summaryHandler from "../../api/library/summary";

function response() {
  const headers = new Map<string, string | string[]>();
  let statusCode = 200;
  let body = "";
  return {
    get statusCode() {
      return statusCode;
    },
    set statusCode(value: number) {
      statusCode = value;
    },
    get body() {
      return body;
    },
    getHeader: (name: string) => headers.get(name),
    setHeader: (name: string, value: string | string[]) =>
      headers.set(name, value),
    end: (value?: string) => {
      body = value ?? "";
    }
  };
}

describe("library profile summary API", () => {
  it("returns the authenticated account's summary from one database call", async () => {
    const summary = {
      stats: { total: 6, watching: 2, completed: 3, episodesWatched: 24, daysWatched: 0.4 },
      statusCounts: { completed: 2, plan_to_watch: 2 },
      recentItems: [],
      airingItems: [],
      favoriteGenres: [{ genre: "Action", count: 3 }]
    };
    const rpc = vi.fn().mockReturnValue({
      overrideTypes: vi.fn().mockResolvedValue({ data: summary, error: null })
    });
    mocks.authenticateRequest.mockResolvedValue({ client: { rpc } });
    const result = response();

    await summaryHandler({ method: "GET", headers: {} } as ApiRequest, result as never);

    expect(rpc.mock.calls).toEqual([["get_library_profile_summary"]]);
    expect(result.statusCode).toBe(200);
    expect(result.getHeader("Cache-Control")).toBe("no-store");
    expect(JSON.parse(result.body)).toEqual({ summary });
  });

  it("returns a temporary error if the database summary is unavailable", async () => {
    const rpc = vi.fn().mockReturnValue({
      overrideTypes: vi.fn().mockResolvedValue({ data: null, error: { code: "PGRST202" } })
    });
    mocks.authenticateRequest.mockResolvedValue({ client: { rpc } });
    const result = response();

    await summaryHandler({ method: "GET", headers: {} } as ApiRequest, result as never);

    expect(result.statusCode).toBe(502);
    expect(JSON.parse(result.body)).toEqual({ error: "Profile summary could not be loaded." });
  });
});
