import { expect, test, type Page } from "@playwright/test";

type InboxModule = typeof import("../src/services/notifications/notificationCloudRepository");

function readInbox(page: Page, owner: string, force = false) {
  return page.evaluate(async ({ owner, force }) => {
    const path = "/src/services/notifications/notificationCloudRepository.ts";
    const { notificationCloudRepository }: InboxModule = await import(path);
    return notificationCloudRepository.get(owner, force);
  }, { owner, force });
}

test("tabs share fresh inbox responses by account and allow a forced read", async ({ context, page }) => {
  await context.route("**/inbox-test", (route) => route.fulfill({
    contentType: "text/html", body: "<!doctype html><title>Inbox test</title>"
  }));
  const requests: string[] = [];
  let releaseFirstRequest!: () => void;
  const firstRequestPending = new Promise<void>((resolve) => { releaseFirstRequest = resolve; });
  await context.route("**/api/notifications", async (route) => {
    const owner = route.request().headers()["x-banime-user"];
    requests.push(owner);
    const responseNumber = requests.length;
    if (responseNumber === 1) await firstRequestPending;
    await route.fulfill({ json: { notifications: [], seenSeasonIds: [responseNumber] } });
  });
  const secondTab = await context.newPage();
  await Promise.all([page.goto("/inbox-test"), secondTab.goto("/inbox-test")]);

  const first = readInbox(page, "inbox-owner");
  const second = readInbox(secondTab, "inbox-owner");
  const concurrentReads = Promise.all([first, second]);
  try {
    await expect.poll(() => secondTab.evaluate(async () => (await navigator.locks.query()).pending
      ?.some((lock) => lock.name === "banime:inbox:inbox-owner"))).toBe(true);
  } finally {
    releaseFirstRequest();
    await concurrentReads;
  }
  const states = await concurrentReads;
  expect(states.map((state) => state.seenSeasonIds)).toEqual([[1], [1]]);
  expect(requests).toEqual(["inbox-owner"]);

  expect((await readInbox(secondTab, "another-owner")).seenSeasonIds).toEqual([2]);
  expect((await readInbox(page, "inbox-owner", true)).seenSeasonIds).toEqual([3]);
  expect((await readInbox(secondTab, "inbox-owner")).seenSeasonIds).toEqual([3]);
  await secondTab.clock.setSystemTime(Date.now() + 121_000);
  expect((await readInbox(secondTab, "inbox-owner")).seenSeasonIds).toEqual([4]);
  expect(requests).toEqual(["inbox-owner", "another-owner", "inbox-owner", "inbox-owner"]);
});
