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
      signal: controller.signal, priority: "background"
    })).rejects.toMatchObject({ name: "AbortError" });
    await vi.advanceTimersByTimeAsync(0);
    controller.abort();

    await cancelled;
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("allows a new query to cancel before using an idle slot", async () => {
    vi.resetModules();
    const { tenraiGet: freshClient } = await import("./client");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const controller = new AbortController();
    const cancelled = expect(freshClient("/cancel-before-dispatch", {
      signal: controller.signal
    })).rejects.toMatchObject({ name: "AbortError" });
    controller.abort();
    await cancelled;
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("starts foreground requests before queued sequel work without bypassing rate limits", async () => {
    vi.useFakeTimers();
    let completeFirst!: (response: Response) => void;
    const firstResponse = new Promise<Response>((resolve) => { completeFirst = resolve; });
    const starts: Array<{ path: string; at: number }> = [];
    const fetchMock = vi.fn((url: string) => {
      const path = new URL(url).pathname;
      starts.push({ path, at: Date.now() });
      return path.endsWith("/first-foreground") ? firstResponse : Promise.resolve(new Response("{}"));
    });
    vi.stubGlobal("fetch", fetchMock);

    const first = tenraiGet("/first-foreground");
    await vi.runAllTimersAsync();
    const sequel = tenraiGet("/queued-sequel", { priority: "background" });
    const search = tenraiGet("/new-search");
    await vi.runAllTimersAsync();
    await search;
    expect(starts.map(({ path }) => path)).toEqual(["/v1/first-foreground", "/v1/new-search"]);

    completeFirst(new Response("{}"));
    await vi.runAllTimersAsync();
    await Promise.all([first, sequel]);
    expect(starts.map(({ path }) => path)).toEqual([
      "/v1/first-foreground", "/v1/new-search", "/v1/queued-sequel"
    ]);
    expect(starts[1].at - starts[0].at).toBeGreaterThanOrEqual(500);
    expect(starts[2].at - starts[1].at).toBeGreaterThanOrEqual(500);
  });
});
