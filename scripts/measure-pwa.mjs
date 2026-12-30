import { chromium, devices } from "@playwright/test";

const target = new URL(process.argv[2] ?? "http://127.0.0.1:4173/");
if (!["http:", "https:"].includes(target.protocol)) {
  throw new Error("Usage: npm run perf:pwa -- [http(s) URL]");
}

const browser = await chromium.launch();
try {
  const context = await browser.newContext({ ...devices["Pixel 7"], serviceWorkers: "allow" });
  const page = await context.newPage();
  await page.goto(target.href, { waitUntil: "domcontentloaded", timeout: 30_000 });
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, undefined, { timeout: 30_000 });
  const precache = await page.evaluate(async () => {
    const names = (await caches.keys()).filter((name) => name.startsWith("workbox-precache-"));
    if (names.length !== 1) throw new Error("Expected one Workbox precache in a fresh browser.");
    const cache = await caches.open(names[0]);
    const entries = await cache.keys();
    const sizes = await Promise.all(entries.map(async (request) => {
      const response = await cache.match(request);
      return {
        script: new URL(request.url).pathname.endsWith(".js"),
        decodedBytes: (await response.arrayBuffer()).byteLength
      };
    }));
    const scripts = sizes.filter(({ script }) => script);
    return {
      entries: sizes.length,
      decodedBytes: sizes.reduce((sum, asset) => sum + asset.decodedBytes, 0),
      scripts: scripts.length,
      scriptDecodedBytes: scripts.reduce((sum, asset) => sum + asset.decodedBytes, 0)
    };
  });
  console.log(JSON.stringify({ target: target.href, serviceWorker: "active", precache }, null, 2));
} finally {
  await browser.close();
}
