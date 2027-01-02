// The design assistant: a panel on wide screens, a sheet from the bottom on a phone, and it asks instead of guessing.
import { expect, test } from "@playwright/test";
import { cleanUp, join, toStudio } from "./people";
test.afterAll(cleanUp);

test("on a phone the assistant opens from a button, asks which room, and closes with Escape", async ({ page }) => {
  test.setTimeout(100_000);
  await page.setViewportSize({ width: 390, height: 800 }); await join(page, "sheet"); await page.goto("/new"); await page.getByRole("button", { name: "Start with this" }).click(); await expect(page).toHaveURL(/describe/); await toStudio(page);
  const box = page.getByLabel("What should change?"), open = page.getByRole("button", { name: "Ask the design assistant" });
  await expect(box).toBeHidden(); await expect(open).toBeVisible(); await expect(open).toHaveAttribute("aria-expanded", "false");
  await open.click(); await expect(box).toBeVisible(); await expect(page.getByRole("button", { name: "Close assistant" })).toHaveAttribute("aria-expanded", "true");
  await box.fill("make it bigger"); await page.getByRole("button", { name: "Preview change" }).click();
  await expect(page.getByText("Which room do you mean?")).toBeVisible(); await expect(box).toBeVisible();
  await box.press("Escape"); await expect(box).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
test("on a desktop the assistant is always open and has no toggle", async ({ page }) => {
  test.setTimeout(100_000);
  await page.setViewportSize({ width: 1400, height: 900 }); await join(page, "desk"); await page.goto("/new"); await page.getByRole("button", { name: "Start with this" }).click(); await expect(page).toHaveURL(/describe/); await toStudio(page);
  await expect(page.getByLabel("What should change?")).toBeVisible(); await expect(page.getByRole("button", { name: "Ask the design assistant" })).toBeHidden();
  await page.getByLabel("What should change?").fill("add a window"); await page.getByRole("button", { name: "Preview change" }).click();
  await expect(page.getByText("Which room should it go in?")).toBeVisible();
});