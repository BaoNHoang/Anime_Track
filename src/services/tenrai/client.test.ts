import { afterEach, describe, expect, it, vi } from "vitest";
import { tenraiGet } from "./client";

describe("Tenrai client response limits", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("rejects an oversized response before decoding or caching it", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response("{}", {
          status: 200,
          headers: { "Content-Length": String(2 * 1024 * 1024 + 1) }
        })
      )
    );

    await expect(tenraiGet("/oversized-test")).rejects.toThrow(
      "Tenrai returned too much data"
    );
  });

  it("stops reading an oversized streamed response without a length header", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(`{"value":"${"x".repeat(2 * 1024 * 1024)}"}`, {
          status: 200
        })
      )
    );

    await expect(tenraiGet("/oversized-stream-test")).rejects.toThrow(
      "Tenrai returned too much data"
    );
  });

  it("fails closed instead of following an upstream redirect", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(tenraiGet("/redirect-policy-test")).resolves.toEqual({});

    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.tenrai.org/v1/redirect-policy-test",
      expect.objectContaining({ redirect: "error" })
    );
  });

  it("does not fetch a cancelled queued request", async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn().mockResolvedValue(
      new Response("{}", { status: 200 })
    );
    vi.stubGlobal("fetch", fetchMock);

    const first = tenraiGet("/active-queue-test");
    await vi.runAllTimersAsync();
    await expect(first).resolves.toEqual({});

    const controller = new AbortController();
    const cancelled = expect(tenraiGet("/cancelled-queue-test", {
      signal: controller.signal
    })).rejects.toMatchObject({ name: "AbortError" });
    await vi.advanceTimersByTimeAsync(0);
    controller.abort();

    await cancelled;
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
