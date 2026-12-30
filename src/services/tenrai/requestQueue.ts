export type TenraiRequestPriority = "foreground" | "background";

const MIN_REQUEST_INTERVAL_MS = 500;
const foreground = new Set<() => void>();
const background = new Set<() => void>();
let lastStartedAt = -Infinity;
let inFlight = 0;
let timer: ReturnType<typeof setTimeout> | undefined;

function drain() {
  if (timer !== undefined) return;
  const queue = foreground.size ? foreground : inFlight === 0 ? background : undefined;
  const start = queue?.values().next().value;
  if (!queue || !start) return;

  const remaining = MIN_REQUEST_INTERVAL_MS - (performance.now() - lastStartedAt);
  if (remaining > 0) {
    timer = setTimeout(() => {
      timer = undefined;
      drain();
    }, remaining);
    return;
  }

  queue.delete(start);
  lastStartedAt = performance.now();
  start();
  drain();
}

export function enqueueTenraiRequest<T>(
  request: () => Promise<T>,
  { priority = "foreground", signal }: { priority?: TenraiRequestPriority; signal?: AbortSignal }
): Promise<T> {
  if (signal?.aborted) return Promise.reject(signal.reason);
  const queue = priority === "background" ? background : foreground;

  return new Promise((resolve, reject) => {
    const abort = () => {
      queue.delete(start);
      if (!foreground.size && !background.size && timer !== undefined) {
        clearTimeout(timer);
        timer = undefined;
      }
      reject(signal?.reason);
    };
    const start = () => {
      signal?.removeEventListener("abort", abort);
      inFlight += 1;
      void request().then(resolve, reject).finally(() => {
        inFlight -= 1;
        drain();
      });
    };
    signal?.addEventListener("abort", abort, { once: true });
    queue.add(start);
    queueMicrotask(drain);
  });
}
