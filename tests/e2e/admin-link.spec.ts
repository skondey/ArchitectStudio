// An admin can reach the admin page from every screen, including inside a project.
import { expect, test } from "@playwright/test";
import { admin, cleanUp, join } from "./people";

test.afterAll(cleanUp);
test("admin link shows on the new project page and inside a project", async ({ page }) => {
  test.setTimeout(100_000);
  const email = await join(page, "Link");
  await page.goto("/new", { waitUntil: "networkidle" }); await page.getByRole("button", { name: "Start with this" }).click(); await expect(page).toHaveURL(/describe/);
  const link = page.getByRole("link", { name: "Admin", exact: true });
  await expect(link).toHaveCount(0);
  expect((await admin().rpc("make_admin", { p_email: email })).data).toBe(true);
  await page.reload(); await expect(link).toBeVisible();
  await page.goto("/new"); await expect(link).toBeVisible();
  await link.click(); await expect(page.getByRole("heading", { name: "Accounts" })).toBeVisible();
});
