import { describe, expect, it, vi } from "vitest";
import { ApiError, type ApiRequest } from "../../api/_lib/http";

const mocks = vi.hoisted(() => ({
  authenticateRequest: vi.fn()
}));

vi.mock("../../api/_lib/supabase.js", () => ({
  authenticateRequest: mocks.authenticateRequest
}));

import libraryHandler from "../../api/library/index";
import deleteHandler from "../../api/library/[animeId]";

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
    setHeader: (name: string, value: string | string[]) => headers.set(name, value),
    end: (value?: string) => {
      body = value ?? "";
    }
  };
}

describe("private library API", () => {
  it("scopes a library read to the authenticated user", async () => {
    const range = vi
      .fn()
      .mockResolvedValue({ data: [{ item: { id: 1 } }], error: null, count: 1 });
    const animeOrder = vi.fn().mockReturnValue({ range });
    const order = vi.fn().mockReturnValue({ order: animeOrder });
    const eq = vi.fn().mockReturnValue({ order });
    const select = vi.fn().mockReturnValue({ eq });
    mocks.authenticateRequest.mockResolvedValue({
      user: { id: "user-a" },
      client: { from: vi.fn().mockReturnValue({ select }) }
    });
    const result = response();

    await libraryHandler({ method: "GET", headers: {} } as ApiRequest, result as never);

    expect(eq).toHaveBeenCalledWith("user_id", "user-a");
    expect(range).toHaveBeenCalledWith(0, 249);
    expect(result.statusCode).toBe(200);
    expect(result.body).toBe('{"items":[{"id":1}],"total":1}');
  });

  it("returns one bounded page with a continuation offset", async () => {
    const firstPage = Array.from({ length: 250 }, (_, index) => ({
      item: { id: index + 1 }
    }));
    const range = vi
      .fn()
      .mockResolvedValue({ data: firstPage, error: null, count: 1001 });
    const animeOrder = vi.fn().mockReturnValue({ range });
    const order = vi.fn().mockReturnValue({ order: animeOrder });
    const eq = vi.fn().mockReturnValue({ order });
    mocks.authenticateRequest.mockResolvedValue({
      user: { id: "user-a" },
      client: { from: vi.fn().mockReturnValue({ select: vi.fn().mockReturnValue({ eq }) }) }
    });
    const result = response();

    await libraryHandler({ method: "GET", headers: {} } as ApiRequest, result as never);

    expect(range).toHaveBeenCalledOnce();
    expect(range).toHaveBeenCalledWith(0, 249);
    expect(JSON.parse(result.body)).toMatchObject({
      total: 1001,
      nextOffset: 250
    });
    expect(JSON.parse(result.body).items).toHaveLength(250);
  });

  it("reports the database library quota as a user-correctable conflict", async () => {
    const upsert = vi.fn().mockResolvedValue({
      error: { code: "P0001", message: "Library can hold at most 5,000 titles." }
    });
    mocks.authenticateRequest.mockResolvedValue({
      user: { id: "user-a" },
      client: { from: vi.fn().mockReturnValue({ upsert }) }
    });
    const item = {
      anime: {
        id: 1, title: "Test", imageUrl: "", largeImageUrl: "", synopsis: "",
        status: "Finished Airing", type: "TV", genres: [], studios: [], url: ""
      },
      status: "completed", progress: 12, notes: "",
      addedAt: "2026-06-01T00:00:00.000Z", updatedAt: "2026-06-02T00:00:00.000Z"
    };
    const result = response();

    await libraryHandler({
      method: "PUT",
      headers: {
        origin: "http://localhost:5173",
        "content-type": "application/json",
        "x-banime-user": "user-a"
      },
      body: { items: [item] }
    } as unknown as ApiRequest, result as never);

    expect(upsert).toHaveBeenCalledOnce();
    expect(result.statusCode).toBe(409);
    expect(result.body).toBe('{"error":"Library can hold at most 5,000 titles."}');
  });

  it("scopes a delete to the authenticated user and validated numeric ID", async () => {
    const inAnime = vi.fn().mockResolvedValue({ error: null });
    const eqUser = vi.fn().mockReturnValue({ in: inAnime });
    const remove = vi.fn().mockReturnValue({ eq: eqUser });
    mocks.authenticateRequest.mockResolvedValue({
      user: { id: "user-a" },
      client: { from: vi.fn().mockReturnValue({ delete: remove }) }
    });
    const result = response();

    await deleteHandler(
      {
        method: "DELETE",
        headers: {
          origin: "http://localhost:5173",
          "x-banime-user": "user-a"
        },
        query: { animeId: "42" }
      } as unknown as ApiRequest,
      result as never
    );

    expect(eqUser).toHaveBeenCalledWith("user_id", "user-a");
    expect(inAnime).toHaveBeenCalledWith("anime_id", [42]);
    expect(result.body).toBe('{"removed":42}');
  });

  it("applies a delete batch to the authenticated library in one call", async () => {
    const inAnime = vi.fn().mockResolvedValue({ error: null });
    const eqUser = vi.fn().mockReturnValue({ in: inAnime });
    const remove = vi.fn().mockReturnValue({ eq: eqUser });
    mocks.authenticateRequest.mockResolvedValue({
      user: { id: "user-a" },
      client: { from: vi.fn().mockReturnValue({ delete: remove }) }
    });
    const result = response();

    await libraryHandler({
      method: "DELETE",
      headers: { origin: "http://localhost:5173", "content-type": "application/json", "x-banime-user": "user-a" },
      body: { animeIds: [42, 43] }
    } as unknown as ApiRequest, result as never);

    expect(remove).toHaveBeenCalledOnce();
    expect(eqUser).toHaveBeenCalledWith("user_id", "user-a");
    expect(inAnime).toHaveBeenCalledWith("anime_id", [42, 43]);
    expect(result.statusCode).toBe(200);
    expect(result.body).toBe('{"removed":2}');
  });

  it.each([
    { ids: [42, "43"], status: 400 },
    { ids: Array.from({ length: 101 }, (_, index) => index + 1), status: 413 }
  ])("rejects malformed or excessive deletion batches before querying ($status)", async ({ ids, status }) => {
    const from = vi.fn();
    mocks.authenticateRequest.mockResolvedValue({ user: { id: "user-a" }, client: { from } });
    const result = response();

    await libraryHandler({
      method: "DELETE",
      headers: { origin: "http://localhost:5173", "content-type": "application/json", "x-banime-user": "user-a" },
      body: { animeIds: ids }
    } as unknown as ApiRequest, result as never);

    expect(from).not.toHaveBeenCalled();
    expect(result.statusCode).toBe(status);
  });

  it("passes the authentication conflict back without performing a mutation", async () => {
    mocks.authenticateRequest.mockRejectedValue(
      new ApiError(409, "The signed-in account changed. Please try again.")
    );
    const result = response();

    await deleteHandler(
      {
        method: "DELETE",
        headers: {
          origin: "http://localhost:5173",
          "x-banime-user": "user-a"
        },
        query: { animeId: "42" }
      } as unknown as ApiRequest,
      result as never
    );

    expect(result.statusCode).toBe(409);
    expect(result.body).toContain("signed-in account changed");
  });

  it("does not query data when session authentication fails", async () => {
    mocks.authenticateRequest.mockRejectedValue(
      new ApiError(401, "Authentication required.")
    );
    const result = response();

    await libraryHandler({ method: "GET", headers: {} } as ApiRequest, result as never);

    expect(result.statusCode).toBe(401);
    expect(result.body).toBe('{"error":"Authentication required."}');
  });
});
