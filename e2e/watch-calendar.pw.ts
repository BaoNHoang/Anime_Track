import { expect, test, type Page } from "@playwright/test";
import type { TrackedAnime } from "../src/domain/tracker/types";

test.use({ timezoneId: "UTC" });

const savedTime = "2026-12-01T00:00:00Z";
const savedBroadcast = { day: "Tuesdays", time: "14:00", timezone: "UTC" };

function tracked(id: number, title: string, catalogStatus: string): TrackedAnime {
  return {
    anime: {
      id, title, status: catalogStatus, type: "TV", imageUrl: "", largeImageUrl: "",
      synopsis: "", genres: [], studios: [], broadcast: savedBroadcast, url: ""
    },
    status: "watching", progress: 1, notes: "", addedAt: savedTime, updatedAt: savedTime
  };
}

async function seedLibrary(page: Page, items: TrackedAnime[]) {
  await page.clock.setFixedTime(new Date("2026-12-14T12:00:00Z"));
  await page.addInitScript((library) => {
    localStorage.setItem("banime:library:v1", JSON.stringify(library));
  }, items);
  await page.route("**/api/auth/session", (route) => route.fulfill({ json: { user: {
    id: "calendar-test-user", email: "calendar@example.test", username: "Calendar test",
    provider: "email", avatarId: "", bannerId: "", scoreStep: 1,
    favorites: { anime: [], characters: [], studios: [], directors: [] }
  } } }));
  await page.route("**/api/library?*", (route) => route.fulfill({ json: { items, total: items.length } }));
  await page.route("**/api/notifications", (route) => route.fulfill({ json: {
    lastCheckedAt: "2026-12-14T12:00:00Z", notifications: [], seenSeasonIds: []
  } }));
}

test("Watch Calendar uses catalog status and times for the weekly schedule", async ({ page }) => {
  const items = [
    tracked(701, "Recently finished series", "Currently Airing"),
    tracked(702, "Current series", "Currently Airing"),
    tracked(703, "Upcoming series", "Not yet aired"),
    tracked(704, "Already finished series", "Finished Airing")
  ];
  await seedLibrary(page, items);
  const requested: number[] = [];
  await page.route("https://api.tenrai.org/v1/**", (route) => route.fulfill({ json: {
    data: [], pagination: { current_page: 1, has_next_page: false }
  } }));
  await page.route("https://api.tenrai.org/v1/anime/*/full", (route) => {
    const id = Number(new URL(route.request().url()).pathname.split("/").at(-2));
    requested.push(id);
    const saved = items.find((item) => item.anime.id === id)!.anime;
    return route.fulfill({ json: { data: {
      mal_id: id, title: saved.title, type: saved.type,
      status: id === 701 ? "Finished Airing" : saved.status,
      broadcast: { ...savedBroadcast, day: "Fridays", time: "19:00" },
      aired: id === 703 ? { from: "2026-12-20T14:00:00Z" } : undefined,
      images: { jpg: { image_url: "", large_image_url: "" } }
    } } });
  });

  await page.goto("/calendar", { waitUntil: "domcontentloaded" });
  const week = page.getByRole("region", { name: "Seven day watch plan" });
  const friday = week.locator(".watch-planner__day").filter({ has: page.getByRole("heading", { name: "Friday", exact: true }) });
  const recap = page.getByRole("region", { name: "Continue watching" });

  await expect(friday.getByRole("button", { name: /Current series.*7:00 PM/i })).toBeVisible();
  await expect(week.getByRole("button", { name: /Upcoming series.*Premiere/ })).toBeVisible();
  await expect(week.getByText("Recently finished series", { exact: true })).toHaveCount(0);
  await expect(week.getByText("Scheduled broadcast", { exact: true })).toHaveCount(0);
  await expect(recap.getByRole("button", { name: "Recently finished series", exact: true })).toBeVisible();
  await expect.poll(() => [...requested].sort()).toEqual([701, 702, 703]);
});

test("Quick logs share the first unchecked episode and Undo across Library, Calendar, and Profile", async ({ page }) => {
  const series = tracked(711, "Series with a gap", "Finished Airing");
  await seedLibrary(page, [
    { ...series, anime: { ...series.anime, episodes: 3 }, progress: 2, episodeHistory: [{ episode: 1 }, { episode: 3 }] },
    { ...tracked(712, "Completed title", "Finished Airing"), status: "completed" }
  ]);
  await page.route("**/api/library", (route) => route.fulfill({
    json: { saved: route.request().postDataJSON().items.length }
  }));
  await page.goto("/library", { waitUntil: "domcontentloaded" });

  const libraryGrid = page.locator(".library-grid");
  const nextEpisode = { name: "Log next episode 2 for Series with a gap", exact: true };
  const libraryButton = libraryGrid.getByRole("button", nextEpisode);
  await expect(libraryGrid.getByRole("button", { name: /^Log next episode/ })).toHaveCount(1);
  await libraryButton.click();
  await expect(libraryButton).toHaveCount(0);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("status").filter({ hasText: /Episode 2 watched/ })).toBeVisible();
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(libraryButton).toBeVisible();

  await page.getByRole("link", { name: "Watch calendar", exact: true }).click();
  await page.getByRole("button", { name: "Pick something for tonight" }).click();
  await expect(page.getByText("Continue with episode 2.", { exact: true })).toBeVisible();
  const calendarButton = page.getByRole("region", { name: "Continue watching" }).getByRole("button", nextEpisode);
  await calendarButton.click();
  await expect(calendarButton).toHaveCount(0);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(calendarButton).toBeVisible();

  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Profile" }).click();
  const profileButton = page.locator(".dashboard-activity").getByRole("button", nextEpisode);
  await profileButton.click();
  await expect(profileButton).toHaveCount(0);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(profileButton).toBeVisible();
});
