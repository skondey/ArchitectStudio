// The main journeys in a real browser, including the confirmation email.
import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

const MAIL = "http://127.0.0.1:54324/api/v1", PASSWORD = "correct-horse-9";
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/shots/${name}.png`, fullPage: true });
async function mailLink(email: string, subject: RegExp) {
  for (let i = 0; i < 40; i++) {
    const { messages } = await (await fetch(`${MAIL}/search?query=${encodeURIComponent(`to:${email}`)}`)).json() as { messages: { ID: string; Subject: string }[] }, m = messages.find((x) => subject.test(x.Subject));
    if (m) { const { HTML } = await (await fetch(`${MAIL}/message/${m.ID}`)).json() as { HTML: string }; return /href="([^"]*auth\/confirm[^"]*)"/.exec(HTML)![1].replaceAll("&amp;", "&"); }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`No email for ${email}`);
}
async function join(page: Page, name: string) {
  const email = `${name}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}@example.test`;
  await page.goto("/signup"); await page.getByLabel("Email").fill(email); await page.getByLabel("Password").fill(PASSWORD); await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("for a link to confirm")).toBeVisible(); await page.goto(await mailLink(email, /confirm/i)); await expect(page).toHaveURL(/\/projects$/); return email;
}
async function noOverflow(page: Page) { expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1); }
async function toStudio(page: Page) {
  for (const box of await page.locator("section[aria-labelledby=brief] .card li input[type=checkbox]").all()) await box.check();
  await page.getByRole("button", { name: "Confirm and add the site" }).click(); await expect(page).toHaveURL(/\/site$/);
  await page.getByLabel("Country").selectOption("GH"); await page.getByLabel("Town and assembly").fill("Kumasi"); await page.getByLabel("Plot width").fill("40"); await page.getByLabel("Plot depth").fill("35");
  await page.getByRole("button", { name: "Continue to layouts" }).click(); await expect(page).toHaveURL(/\/layouts$/); await page.getByRole("button", { name: "Choose compact" }).click(); await expect(page).toHaveURL(/\/studio$/);
}

test("brief to saved concept, log out, come back and export", async ({ page }) => {
  const email = await join(page, "ama");
  await page.getByRole("link", { name: "New project" }).first().click(); await expect(page.getByText("Describe your own building")).toBeVisible(); await shot(page, "1-new"); await page.getByRole("button", { name: "Describe it" }).click();
  await page.getByLabel("What do you need?").fill("A two-storey house with four bedrooms, a home office and a step-free bedroom downstairs for my mother"); await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("Proposed changes")).toBeVisible(); await expect(page.getByText("Demo mode", { exact: true })).toBeVisible(); await page.getByRole("button", { name: "Use these changes" }).click(); await expect(page.getByLabel("Number of Step-free bedroom")).toHaveValue("1"); await shot(page, "2-describe");
  await expect(page.getByRole("button", { name: "Confirm and add the site" })).toBeDisabled(); await toStudio(page); await expect(page.locator(".canvas svg")).toBeVisible(); await expect(page.locator("header strong")).toHaveText("My house"); await shot(page, "3-studio");
  await page.getByLabel("What should change?").fill("make the kitchen bigger"); await page.getByRole("button", { name: "Preview change" }).click(); await expect(page.getByText("Preview. Not saved yet.")).toBeVisible(); await page.getByRole("button", { name: "Apply change" }).click(); await expect(page.getByText("All drawings and schedules now show this change")).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).click(); await expect(page.getByText("Undone and saved.")).toBeVisible(); await page.getByRole("button", { name: "Redo" }).click(); await expect(page.getByText("Redone and saved.")).toBeVisible();
  await page.getByRole("button", { name: "3D", exact: true }).click(); await expect(page.locator(".view3d canvas")).toBeVisible(); await page.waitForTimeout(800); await shot(page, "4-3d"); await page.getByRole("button", { name: "South" }).click(); await shot(page, "5-south"); await page.getByRole("button", { name: "Section" }).click(); await shot(page, "6-section");
  await page.getByLabel("What is it for?").fill("First meeting"); await page.getByRole("button", { name: "Save revision" }).click(); await expect(page.getByText("Revision 1 saved")).toBeVisible();
  await page.getByRole("button", { name: "Log out" }).click(); await expect(page).toHaveURL(/\/login/); await page.getByLabel("Email").fill(email); await page.getByLabel("Password").fill(PASSWORD); await page.getByRole("button", { name: "Log in" }).click();
  await shot(page, "7-projects"); await page.locator("main h2 a").click(); await expect(page).toHaveURL(/\/studio$/);
  await page.getByRole("link", { name: "Review engineering" }).click(); await expect(page.getByText("No ground investigation report")).toBeVisible(); await expect(page.getByText("Insufficient information")).toBeVisible(); await shot(page, "8-engineering");
  await page.getByRole("link", { name: "Export", exact: true }).click(); await expect(page.getByText("Drawing list").first()).toBeVisible(); await shot(page, "9-export");
  const [pdf] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Drawings (PDF), revision 1" }).click()]); expect(pdf.suggestedFilename()).toMatch(/Revision-1\.pdf$/); await pdf.saveAs("test-results/shots/set.pdf"); expect(readFileSync("test-results/shots/set.pdf").subarray(0, 5).toString()).toBe("%PDF-");
  const [csv] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Room list (CSV), working draft" }).click()]); expect(readFileSync(await csv.path(), "utf8")).toContain("Kitchen and dining");
});

test("tall building, file upload, comments, sharing and privacy between accounts", async ({ page, browser }) => {
  await join(page, "kofi"); await page.goto("/new"); await page.getByText("Mixed-use building").click(); await page.getByLabel("Storeys above ground").fill("12"); await page.getByRole("button", { name: "Start with this" }).click(); await expect(page).toHaveURL(/describe/); await toStudio(page);
  await expect(page.locator('aside select').first().locator("option")).toHaveCount(12); await page.getByRole("button", { name: "3D", exact: true }).click(); await page.locator('aside select').first().selectOption({ index: 0 }); await page.waitForTimeout(1200); await shot(page, "10-tower");
  const id = /\/p\/([^/]+)/.exec(page.url())![1];
  await page.goto(`/p/${id}/site`); const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  await page.getByLabel("Add a file").setInputFiles({ name: "plot.png", mimeType: "image/png", buffer: png }); await expect(page.getByText("plot.png was added.")).toBeVisible();
  await page.getByLabel("Add a file").setInputFiles({ name: "fake.pdf", mimeType: "application/pdf", buffer: Buffer.from("not a pdf at all") }); await expect(page.getByText("not a real PDF")).toBeVisible();
  await page.goto(`/p/${id}/review`); await page.getByLabel("Comment", { exact: true }).fill("Is the lift big enough?"); await page.getByRole("button", { name: "Add comment" }).click(); await expect(page.getByText("Comment added.")).toBeVisible();
  const other = await browser.newContext({ baseURL: "http://localhost:3000" }), p2 = await other.newPage(), email = await join(p2, "yaa");
  for (const u of [`/p/${id}/studio`, `/p/${id}/review`]) { await p2.goto(u); await expect(p2.getByText("Page not found")).toBeVisible(); } expect((await p2.request.get(`/p/${id}/export/file?format=json`)).status()).toBe(404);
  await page.getByLabel("Email").fill(email); await page.getByRole("button", { name: "Add person" }).click(); await expect(page.getByText("Added.", { exact: true })).toBeVisible(); await shot(page, "11-review");
  await p2.goto(`/p/${id}/studio`); await expect(p2.getByText("View only")).toBeVisible(); await expect(p2.getByRole("button", { name: "Undo" })).toBeDisabled(); await other.close();
});

test("two tabs, dark mode, phone size, password reset and project housekeeping", async ({ page, context }) => {
  const email = await join(page, "esi"); await page.goto("/new"); await page.getByRole("button", { name: "Start with this" }).click(); await expect(page).toHaveURL(/describe/);
  const tab = await context.newPage(); await tab.goto(page.url()); await page.getByLabel("Budget").fill("Small"); await expect(page.getByText("All changes saved")).toBeVisible(); await expect(page.getByText(/Working draft 2/)).toBeVisible();
  await tab.getByLabel("Budget").fill("Large"); await expect(tab.getByText("changed in another tab")).toBeVisible(); await tab.close();
  await page.getByRole("button", { name: "Dark mode" }).click(); await expect(page.locator("html")).toHaveAttribute("data-theme", "dark"); await expect(page.getByLabel("Budget")).toHaveValue("Small"); await page.reload(); await expect(page.locator("html")).toHaveAttribute("data-theme", "dark"); await expect(page.getByLabel("Budget")).toHaveValue("Small"); await shot(page, "12-dark-describe");
  await toStudio(page); await shot(page, "13-dark-studio"); const base = page.url().replace(/studio$/, "");
  await page.setViewportSize({ width: 375, height: 800 }); for (const s of ["building", "describe", "site", "layouts", "studio", "engineering", "export", "review"]) { await page.goto(base + s); await expect(page.locator("main h1")).toBeAttached(); await noOverflow(page); if (["studio", "describe"].includes(s)) await shot(page, `14-phone-${s}`); }
  await page.setViewportSize({ width: 1280, height: 800 }); await page.goto("/projects"); await page.getByRole("button", { name: /^Duplicate/ }).click(); await expect(page.getByRole("link", { name: /\(copy\)/ })).toBeVisible();
  await page.getByRole("button", { name: /^Archive .*copy/ }).click(); await expect(page.getByRole("link", { name: /\(copy\)/ })).toHaveCount(0); await page.getByRole("link", { name: "Show archived projects" }).click(); await expect(page.getByRole("heading", { name: "Archived projects" })).toBeVisible(); await page.getByRole("button", { name: /^Delete/ }).click(); await page.getByRole("button", { name: "Delete for good" }).click(); await expect(page.getByText("Nothing is archived")).toBeVisible();
  await page.getByRole("button", { name: "Log out" }).click(); await expect(page).toHaveURL(/login/); await page.goto(base + "studio"); await expect(page).toHaveURL(/\/login\?next=/);
  await page.goto("/forgot"); await page.getByLabel("Email").fill(email); await page.getByRole("button", { name: "Send reset link" }).click(); await expect(page.getByText("a reset link is on its way")).toBeVisible(); await page.goto(await mailLink(email, /password|reset/i)); await expect(page).toHaveURL(/\/reset$/); await page.getByLabel("Password").fill("another-long-one-7"); await page.getByRole("button", { name: "Save password" }).click(); await expect(page).toHaveURL(/\/projects$/);
});
