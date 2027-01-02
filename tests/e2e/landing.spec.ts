// The public front page and notes page work without logging in.
import { expect, test } from "@playwright/test";

test("front page shows the headline, three designs and a loading picture", async ({ page }) => {
  await page.goto("/"); await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Your ideas.");
  await expect(page.locator(".lp-card")).toHaveCount(3);
  await expect(page.locator(".lp-card svg")).toHaveCount(3);
  const img = page.locator(".lp-story img"); await img.scrollIntoViewIfNeeded();
  await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.getByRole("link", { name: "Open studio" }).click(); await expect(page).toHaveURL(/\/login\?next=%2Fprojects/);
});
test("notes page is public and says where to write", async ({ page }) => {
  await page.goto("/"); await page.getByRole("link", { name: /Privacy/ }).click(); await expect(page).toHaveURL(/\/notes$/);
  await expect(page.getByRole("heading", { name: "Privacy and design notes" })).toBeVisible(); await expect(page.locator("#contact")).toBeVisible();
});
test("the front page fits a phone", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 }); await page.goto("/");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.getByRole("link", { name: "Step into the studio" })).toBeVisible();
});