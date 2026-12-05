import { afterEach, describe, expect, it, vi } from "vitest";
import { accountApi } from "./accountApi";

describe("account API client", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("identifies a non-JSON response instead of reporting a network failure", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response("<html>Not an API response</html>", {
          status: 500,
          headers: { "Content-Type": "text/html; charset=utf-8" }
        })
      )
    );

    const result = await accountApi.session();

    expect(result.error).toContain("account API is not running");
  });

  it("binds session revocation to the same-origin account API and expected user", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ message: "Other devices signed out." }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      })
    );
    vi.stubGlobal("fetch", fetchMock);

    await accountApi.forUser("user-a").signOutOtherSessions();

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/auth/sessions-others",
      expect.objectContaining({
        method: "POST",
        credentials: "same-origin",
        headers: expect.objectContaining({ "X-Banime-User": "user-a" })
      })
    );
  });
});
