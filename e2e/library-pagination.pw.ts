import { expect, test, type Page } from "@playwright/test";
import type { TrackedAnime } from "../src/domain/tracker/types";

const savedAt = "2026-12-01T00:00:00Z";

function trackedSeries(index: number): TrackedAnime {
  return {
    anime: {
      id: index + 1, title: `Library series ${index + 1}`, status: "Finished Airing",
      type: "TV", imageUrl: "", largeImageUrl: "", synopsis: "", genres: [], studios: [], url: ""
    },
    status: "completed", progress: 1, notes: "", addedAt: savedAt, updatedAt: savedAt
  };
}

async function seedLibrary(page: Page, items: TrackedAnime[]) {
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
}

test("Library fills the last row before continuing to the next page", async ({ page }, testInfo) => {
  const items = Array.from({ length: 66 }, (_, index) => trackedSeries(index));
  await seedLibrary(page, items);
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

test("Library restores the working view while Profile links open their own filters", async ({ page }) => {
  const items = Array.from({ length: 68 }, (_, index): TrackedAnime => {
    const item = trackedSeries(index);
    return {
      ...item,
      anime: { ...item.anime, genres: ["Drama"] },
      status: index < 66 ? "watching" : "completed",
      progress: index + 1,
      notes: "watch notes",
      userScore: 8
    };
  });
  await seedLibrary(page, items);
  // Wait for the scoped library load to populate Profile, even if the separate summary is unavailable.
  await page.route("**/api/library/summary", (route) => route.fulfill({ status: 502, json: {} }));
  await page.goto("/library", { waitUntil: "domcontentloaded" });
  const tools = page.getByRole("navigation", { name: "Library tools" });
  const search = page.getByRole("textbox", { name: "Search library" });
  const sort = page.getByRole("combobox", { name: "Sort", exact: true });
  const type = page.getByRole("combobox", { name: "Type", exact: true });
  const genre = page.getByRole("combobox", { name: "Genre", exact: true });
  const score = page.getByRole("combobox", { name: "Your score", exact: true });
  const pagination = page.getByRole("navigation", { name: "Library pages" });
  const firstCard = page.locator(".library-grid").getByRole("button", { name: /^Open and edit/ }).first();
  await page.getByRole("button", { name: /^Watching 66$/ }).click();
  await search.fill("watch notes");
  await type.selectOption("TV");
  await genre.selectOption("Drama");
  await score.selectOption("8");
  await sort.selectOption("progress");
  await pagination.getByRole("button", { name: "Next" }).click();
  await expect(pagination).toContainText("Page 2 of 2");
  const resumedTitle = (await firstCard.getAttribute("aria-label"))!;

  await tools.getByRole("link", { name: "Watch calendar" }).click();
  await expect(page).toHaveURL(/\/calendar$/);
  await expect(page.getByRole("heading", { name: "Watch calendar", exact: true })).toHaveCount(1);
  await tools.getByRole("link", { name: "Library", exact: true }).click();
  await expect(page).toHaveURL(/\/library$/);
  await expect(search).toHaveValue("watch notes");
  await expect(type).toHaveValue("TV");
  await expect(genre).toHaveValue("Drama");
  await expect(score).toHaveValue("8");
  await expect(sort).toHaveValue("progress");
  await expect(page.getByRole("button", { name: /^Watching 66$/ })).toHaveClass("is-active");
  await expect(pagination).toContainText("Page 2 of 2");
  await expect(firstCard).toHaveAccessibleName(resumedTitle);

  await page.goBack();
  await page.goBack();
  await expect(page).toHaveURL(/\/library\?status=watching$/);
  await expect(pagination).toContainText("Page 2 of 2");
  await expect(firstCard).toHaveAccessibleName(resumedTitle);

  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Profile" }).click();
  await page.getByRole("region", { name: "Library summary" }).getByRole("link", { name: "2 Completed" }).click();
  await expect(page).toHaveURL(/\/library\?status=completed$/);
  await expect(search).toHaveValue("");
  await expect(sort).toHaveValue("updated");
  await expect(page.locator(".library-grid").getByRole("button")).toHaveCount(2);
});
