import { expect, test } from "@playwright/test";

test("Discover keeps extra categories and filters available without crowding the page", async ({ page }) => {
  await page.goto("/discover?feed=1990s", { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("group", { name: "Discover view" })).toHaveCount(0);

  const moreCategories = page.getByRole("combobox", { name: "More browse categories" });
  const moreFilters = page.getByRole("button", { name: "More filters" });
  await expect(moreCategories).toHaveValue("1990s");
  await expect(page.getByRole("button", { name: "Airing now" })).toBeVisible();
  await expect(page.getByLabel("Year", { exact: true })).toHaveCount(0);

  await moreFilters.click();
  await page.getByLabel("Year", { exact: true }).fill("1999");
  await expect(moreFilters).toHaveText("More filters (1)");
  await moreFilters.click();
  await expect(page.getByLabel("Year", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(moreFilters).toHaveText("More filters");

  await moreCategories.selectOption("classics");
  await expect(page).toHaveURL(/\/discover\?feed=classics$/);
  await page.getByRole("button", { name: "Airing now" }).click();
  await expect(page).toHaveURL(/\/discover$/);
});

test("catalog search fits shared rows on desktop and wraps at narrow touch widths", async ({ page, isMobile }) => {
  if (isMobile) await page.setViewportSize({ width: 320, height: 700 });
  await page.route("https://api.tenrai.org/**", (route) => route.fulfill({ json: { data: [] } }));
  await page.route("**/api/auth/session", (route) => route.fulfill({ json: { user: {
    id: "catalog-controls-user", email: "catalog@example.test", username: "Catalog test",
    provider: "email", avatarId: "", bannerId: "", scoreStep: 1,
    favorites: { anime: [], characters: [], studios: [], directors: [] }
  } } }));
  await page.route("**/api/library?*", (route) => route.fulfill({ json: { items: [], total: 0 } }));
  await page.route("**/api/notifications", (route) => route.fulfill({ json: {
    lastCheckedAt: new Date().toISOString(), notifications: [], seenSeasonIds: []
  } }));

  for (const [route, label, chip] of [
    ["/discover", "Search anime", /^Airing now$/], ["/library", "Search library", /^All \d/]
  ] as const) {
    await page.goto(route, { waitUntil: "domcontentloaded" });
    const panel = page.locator(".query-panel");
    const search = panel.getByRole("textbox", { name: label, exact: true });
    const chipButton = panel.getByRole("button", { name: chip });
    await expect(search).toBeVisible();
    await expect(chipButton).toBeVisible();
    const field = (await search.boundingBox())!;
    const button = (await chipButton.boundingBox())!;
    if (isMobile) {
      expect(button.y).toBeGreaterThanOrEqual(field.y + field.height);
      expect(button.height).toBeGreaterThanOrEqual(44);
      await expect(panel.locator(".query-controls")).toHaveCSS("grid-template-columns", /^[\d.]+px [\d.]+px$/);
    } else {
      expect(Math.abs(button.y - field.y)).toBeLessThanOrEqual(2);
      expect((await panel.boundingBox())!.height).toBeLessThan(100);
    }
    const panelRight = await panel.evaluate((node) => node.getBoundingClientRect().right);
    const controls = panel.locator(".search-box, .query-controls > label");
    expect(await controls.evaluateAll((nodes, right) =>
      nodes.every((node) => node.getBoundingClientRect().right <= right), panelRight
    )).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

    await search.fill("Frieren");
    const clear = panel.getByRole("button", { name: /^Clear (library )?search$/ });
    if (isMobile) {
      const target = (await clear.boundingBox())!;
      expect(target.width).toBeGreaterThanOrEqual(44);
      expect(target.height).toBeGreaterThanOrEqual(44);
    }
    await clear.click();
    await expect(search).toHaveValue("");
  }
});
