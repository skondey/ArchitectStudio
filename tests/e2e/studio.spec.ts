// Architect mode in a real browser: typing, dragging, adding, removing, styles,
// elevations, 3D and the admin page.
import { expect, test, type Page } from "@playwright/test";
import { admin, cleanUp, join, toStudio } from "./people";

test.afterAll(cleanUp);
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/shots/${name}.png` });
const saved = (page: Page) => expect(page.getByText("All changes saved")).toBeVisible();
const problems = (page: Page) => { const list: string[] = []; page.on("pageerror", (e) => list.push(e.message)); page.on("console", (m) => { if (m.type() === "error") list.push(m.text()); }); return list; };
async function studio(page: Page, name: string) { await page.setViewportSize({ width: 1500, height: 950 }); await join(page, name); await page.goto("/new"); await page.getByRole("button", { name: "Start with this" }).click(); await expect(page).toHaveURL(/describe/); await toStudio(page); await page.getByRole("button", { name: "Architect mode" }).click(); await expect(page.getByRole("heading", { name: "Whole building" })).toBeVisible(); }
const centre = async (page: Page, sel: string) => { const b = (await page.locator(sel).first().boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
async function drag(page: Page, from: { x: number; y: number }, dx: number, dy: number, name?: string) { await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move(from.x + dx / 2, from.y + dy / 2, { steps: 4 }); await page.mouse.move(from.x + dx, from.y + dy, { steps: 4 }); if (name) await shot(page, name); await page.mouse.up(); }

test("plan: type sizes, drag furniture and walls, add and remove, undo", async ({ page }) => {
  const errors = problems(page); await studio(page, "plan"); await shot(page, "s1-plan");
  await page.locator(".rooms button", { hasText: "Kitchen" }).first().click(); await expect(page.getByRole("heading", { name: /Kitchen/, level: 2 })).toBeVisible(); await shot(page, "s2-room");
  const width = page.locator(".inspector").getByLabel("Width"), before = await width.inputValue(); await width.fill("4.2"); await width.press("Enter"); await expect(width).toHaveValue(/^4\.2/); await saved(page);
  await width.fill("cats"); await width.press("Enter"); await expect(page.getByText("Type a size, such as")).toBeVisible(); await width.press("Escape");
  await page.getByRole("button", { name: "Undo", exact: true }).click(); await expect(page.getByText("Undone and saved.")).toBeVisible(); await expect(width).toHaveValue(before);
  await page.getByRole("button", { name: "Slate", exact: false }).first().click(); await saved(page);
  const item = page.locator('[data-edit^="item:"]').last(), id = (await item.getAttribute("data-edit"))!, was = await item.boundingBox(); await drag(page, await centre(page, `[data-edit="${id}"]`), 24, 18, "s3-drag-item"); await saved(page); await expect.poll(async () => { const b = (await page.locator(`[data-edit="${id}"]`).boundingBox())!; return Math.abs(b.x - was!.x) + Math.abs(b.y - was!.y); }).toBeGreaterThan(4);
  await expect(page.locator(".inspector").getByRole("button", { name: "Turn" })).toBeVisible(); await page.keyboard.press("ArrowRight"); await saved(page); const count = await page.locator('[data-edit^="item:"]').count(); await page.keyboard.press("Delete"); await expect(page.locator('[data-edit^="item:"]')).toHaveCount(count - 1); await page.keyboard.press("Control+z"); await expect(page.locator('[data-edit^="item:"]')).toHaveCount(count);
  await page.getByRole("button", { name: "Add", exact: true }).click(); await page.locator(".tile", { hasText: "Armchair" }).dragTo(page.locator('[data-edit^="room:"]').last(), { force: true }); await expect(page.locator('[data-edit^="item:"]')).toHaveCount(count + 1); await expect(page.locator(".inspector h2")).toHaveText("Armchair"); await shot(page, "s4-add");
  await page.keyboard.press("Escape"); const size = page.locator(".edit .pill").last(); await size.click(); await expect(page.locator(".size-box")).toBeVisible(); await shot(page, "s5-size"); await page.locator(".size-box input").fill("13"); await page.locator(".size-box input").press("Enter"); await expect(page.locator(".inspector").getByLabel("Width")).toHaveValue(/^13/); await saved(page);
  await page.locator(".inspector").getByRole("button", { name: "L shape" }).click(); await saved(page); await shot(page, "s6-lshape");
  await page.reload(); await expect(page.locator(".inspector").getByLabel("Width")).toHaveValue(/^13/); expect(errors).toEqual([]);
  await page.setViewportSize({ width: 375, height: 800 }); expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1); await page.screenshot({ path: "test-results/shots/s16-phone.png", fullPage: true });
});

test("styles, elevations, section and 3D", async ({ page }) => {
  test.setTimeout(90_000); const errors = problems(page); await studio(page, "look");
  await page.getByRole("button", { name: "Styles" }).click(); await expect(page.locator(".style-row")).toHaveCount(5); await expect(page.locator(".style-row svg")).toHaveCount(15); await page.screenshot({ path: "test-results/shots/s7-styles.png", fullPage: true });
  await page.getByRole("button", { name: "Use Urban industrial" }).click(); await saved(page); await expect(page.locator(".style-row.chosen h2")).toHaveText("Urban industrial");
  await page.getByRole("button", { name: "South" }).click(); await expect(page.locator('.edit [data-edit^="open:"]').first()).toBeVisible(); const o = '.edit [data-edit^="open:"]'; await drag(page, await centre(page, o), 20, 0); await saved(page); await shot(page, "s8-front");
  const h = page.locator(".inspector").getByLabel("Height"); await h.fill("90"); await h.press("Enter"); await expect(page.getByText("The largest height allowed here is 6 m.")).toBeVisible(); await h.fill("2.2"); await h.press("Enter"); await expect(h).toHaveValue("2.20 m"); await expect(page.getByText("The largest height")).toHaveCount(0); await saved(page);
  await page.getByRole("button", { name: "Section" }).click(); await page.locator(".slide input").fill("4"); await shot(page, "s9-section"); await page.getByRole("button", { name: "Foundation" }).click(); await shot(page, "s10-foundation");
  await page.getByRole("button", { name: "3D", exact: true }).click(); await expect(page.locator(".view3d canvas")).toBeVisible(); await page.waitForTimeout(1500); await shot(page, "s11-3d");
  await page.getByRole("button", { name: "Look inside" }).click(); await page.waitForTimeout(1200); await shot(page, "s12-inside"); await page.getByRole("button", { name: "Stand in the room" }).click(); await page.waitForTimeout(1200); await shot(page, "s13-room"); await page.getByRole("button", { name: "Cut through" }).click(); await page.waitForTimeout(1200); await shot(page, "s14-cut");
  expect(errors.filter((e) => !/WebGL|GPU|GL Driver/i.test(e))).toEqual([]);
});

test("admin sees accounts, pauses one, and users see no admin page", async ({ page, browser }) => {
  const other = await browser.newContext({ baseURL: test.info().project.use.baseURL }), p2 = await other.newPage(), email = await join(p2, "guest"), boss = await join(page, "boss");
  await expect(page.getByRole("link", { name: "Admin" })).toHaveCount(0); await page.goto("/admin"); await expect(page.getByText("Page not found")).toBeVisible();
  expect((await admin().rpc("make_admin", { p_email: boss })).data).toBe(true); await page.goto("/projects"); await page.getByRole("link", { name: "Admin" }).click(); await page.getByLabel("Search by name or email").fill(email); await page.getByRole("button", { name: "Search" }).click(); await expect(page.locator(".person")).toHaveCount(1); await shot(page, "s15-admin");
  await page.getByRole("button", { name: `Pause: ${email}` }).click(); await page.getByRole("button", { name: "Yes" }).click(); await expect(page.getByText("Paused", { exact: true })).toBeVisible();
  await p2.goto("/projects"); await expect(p2).toHaveURL(/login\?notice=paused/); await expect(p2.getByText("This account is paused")).toBeVisible(); await p2.goto("/account"); await expect(p2).toHaveURL(/paused/);
  await page.getByRole("button", { name: `Unpause: ${email}` }).click(); await page.getByRole("button", { name: "Yes" }).click(); await expect(page.getByText("Paused", { exact: true })).toHaveCount(0); await p2.goto("/projects"); await expect(p2).toHaveURL(/\/projects$/); await other.close();
  await page.setViewportSize({ width: 375, height: 800 }); for (const u of ["/admin", "/account", "/projects"]) { await page.goto(u); expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1); }
});

test("sign-up form explains problems before anything is sent", async ({ page }) => {
  await page.goto("/signup"); await expect(page.getByLabel("Your name")).toBeVisible(); await page.getByLabel("Your name").fill(" "); await page.getByLabel("Email").fill("a@example.test"); await page.getByLabel("Password").fill("long-enough-1"); await page.getByRole("button", { name: "Create account" }).click(); await expect(page.getByText("Enter your name.")).toBeVisible();
});
