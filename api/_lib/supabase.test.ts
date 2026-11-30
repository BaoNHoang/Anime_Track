import type { ServerResponse } from "node:http";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ApiRequest } from "./http.js";
import { authenticateRequest } from "./supabase.js";

const { createClient, getUser, refreshSession } = vi.hoisted(() => ({
  createClient: vi.fn(),
  getUser: vi.fn(),
  refreshSession: vi.fn()
}));

vi.mock("@supabase/supabase-js", () => ({ createClient }));

const owner = { id: "user-a", email_confirmed_at: "2026-01-01" };

function request(cookie: string, expectedUser?: string) {
  return {
    headers: { cookie, ...(expectedUser === undefined ? {} : { "x-banime-user": expectedUser }) }
  } as ApiRequest;
}

function response() {
  return { getHeader: vi.fn(), setHeader: vi.fn() } as unknown as ServerResponse;
}

describe("authenticated account binding", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("SUPABASE_URL", "https://project.example.test");
    vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "test-key");
    createClient.mockReturnValue({ auth: { getUser, refreshSession } });
    getUser.mockResolvedValue({ data: { user: owner }, error: null });
  });

  afterEach(() => vi.unstubAllEnvs());

  it("permits private access when the verified account agrees with the request", async () => {
    await expect(authenticateRequest(request("banime_access=test", owner.id), response()))
      .resolves.toMatchObject({ user: owner });
  });

  it("lets session discovery identify the current account before private reads", async () => {
    await expect(authenticateRequest(request("banime_access=test"), response(), "session"))
      .resolves.toMatchObject({ user: owner });
  });

  it("requires an expected account on private requests", async () => {
    await expect(authenticateRequest(request("banime_access=test"), response()))
      .rejects.toMatchObject({ status: 409 });
    expect(createClient).toHaveBeenCalledTimes(1);
  });

  it("checks the refreshed account before attaching session cookies", async () => {
    refreshSession.mockResolvedValue({
      data: { user: owner, session: { access_token: "new-access", refresh_token: "new-refresh" } },
      error: null
    });
    const res = response();
    await expect(authenticateRequest(request("banime_refresh=test", "user-b"), res))
      .rejects.toMatchObject({ status: 409 });
    expect(res.setHeader).not.toHaveBeenCalled();
  });
});
