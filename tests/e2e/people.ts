// Test accounts. Codes are read from the local database's admin API, so these
// tests never send an email, whatever mail server the project is set up with.
import { execSync } from "node:child_process";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { expect, type Page } from "@playwright/test";

export const PASSWORD = "correct-horse-9";
let client: SupabaseClient; const made: string[] = [];
export function admin() {
  if (client) return client;
  const env = execSync("npx --no-install supabase status -o env", { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }), get = (k: string) => new RegExp(`^${k}="?([^"\\r\\n]+)`, "m").exec(env)![1];
  if (!/127\.0\.0\.1|localhost/.test(get("API_URL"))) throw new Error("These tests run only on the local database.");
  return (client = createClient(get("API_URL"), get("SECRET_KEY"), { auth: { persistSession: false } }));
}
/** Makes an unconfirmed account the way the sign-up form does, then types its code. */
export async function join(page: Page, name: string) {
  const email = `${name}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}@example.test`, { data, error } = await admin().auth.admin.generateLink({ type: "signup", email, password: PASSWORD, options: { data: { name } } }); if (error) throw error; made.push(data.user!.id);
  await typeCode(page, email, data.properties!.email_otp, "signup"); await expect(page).toHaveURL(/\/projects$/); return email;
}
export async function typeCode(page: Page, email: string, code: string, kind: "signup" | "recovery") {
  await page.goto(`/verify?kind=${kind}`); await page.getByLabel("Email").fill(email); await page.getByLabel("6-digit code").fill(code); await page.getByRole("button", { name: "Continue" }).click();
}
export async function recoveryCode(email: string) { const { data, error } = await admin().auth.admin.generateLink({ type: "recovery", email }); if (error) throw error; return data.properties!.email_otp; }
/** Removes only the accounts this run made. */
export async function cleanUp() { for (const id of made.splice(0)) await admin().auth.admin.deleteUser(id); }
export async function toStudio(page: Page) {
  const boxes = page.locator("section[aria-labelledby=brief] .card li input[type=checkbox]"); await expect(boxes.first()).toBeVisible();
  for (const box of await boxes.all()) await box.check();
  await page.getByRole("button", { name: "Confirm and add the site" }).click(); await expect(page).toHaveURL(/\/site$/);
  await page.getByLabel("Country").selectOption("GH"); await page.getByLabel("Town and assembly").fill("Kumasi"); await page.getByLabel("Plot width").fill("40"); await page.getByLabel("Plot depth").fill("35");
  await page.getByRole("button", { name: "Continue to layouts" }).click(); await expect(page).toHaveURL(/\/layouts$/); await page.getByRole("button", { name: /^Choose/ }).first().click(); await expect(page).toHaveURL(/\/studio$/);
}
