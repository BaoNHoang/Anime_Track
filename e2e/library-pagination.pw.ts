import { expect, test } from "@playwright/test";
import type { TrackedAnime } from "../src/domain/tracker/types";

test("Library fills the last row before continuing to the next page", async ({ page }, testInfo) => {
  const savedAt = "2026-12-01T00:00:00Z";
  const items: TrackedAnime[] = Array.from({ length: 66 }, (_, index) => ({
    anime: {
      id: index + 1, title: `Library series ${index + 1}`, status: "Finished Airing",
      type: "TV", imageUrl: "", largeImageUrl: "", synopsis: "", genres: [], studios: [], url: ""
    },
    status: "completed", progress: 1, notes: "", addedAt: savedAt, updatedAt: savedAt
  }));
  await page.addInitScript((library) => {
    localStorage.setItem("banime:library:v1", JSON.stringify(library));
  }, items);
  await page.route("**/api/auth/session", (route) => route.fulfill({ json: { user: {
    id: "pagination-test-user", email: "pagination@example.test", username: "Pagination test",
    provider: "email", avatarId: "", bannerId: "", scoreStep: 1,
    favorites: { anime: [], characters: [], studios: [], directors: [] }
  } } }));
  await page.route("**/api/library?*", (route) => route.fulfill({ json: { items, total: items.length } }));
  await page.route("**/api/notifications", (route) => route.fulfill({ json: {
    lastCheckedAt: savedAt, notifications: [], seenSeasonIds: []
  } }));

  await page.goto("/library", { waitUntil: "domcontentloaded" });
  const grid = page.locator(".library-grid");
  const cards = grid.getByRole("button");
  const pagination = page.getByRole("navigation", { name: "Library pages" });
  const isDesktop = testInfo.project.name === "desktop-chromium";
  const firstPageSize = isDesktop ? 63 : 60;
  await expect(cards).toHaveCount(firstPageSize);
  await expect(cards.last()).toHaveAccessibleName(`Open and edit Library series ${firstPageSize}`);

  await pagination.getByRole("button", { name: "Next" }).click();
  await expect(pagination).toContainText("Page 2 of 2");
  await expect(cards).toHaveCount(items.length - firstPageSize);
  await expect(cards.first()).toHaveAccessibleName(`Open and edit Library series ${firstPageSize + 1}`);

  if (isDesktop) {
    await page.setViewportSize({ width: 900, height: 800 });
    await expect(cards).toHaveCount(6);
    await expect(grid.getByRole("button", { name: "Open and edit Library series 64" })).toBeVisible();
  }
  await pagination.getByRole("button", { name: "Previous" }).click();
  await expect(cards.first()).toHaveAccessibleName("Open and edit Library series 1");
});
