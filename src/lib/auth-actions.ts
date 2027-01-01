"use server";
// Sign-up, login and password actions, handled by Supabase Auth.
import { redirect } from "next/navigation";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { db, requireAdmin, requireUser } from "./supabase/server";

/** "code" is set when the next step is to type the code from an email. */
export interface AuthState { message: string; ok: boolean; code?: { email: string; kind: "signup" | "recovery" } }
const nameSchema = z.string().trim().min(1).max(80);
const emailSchema = z.email().max(200), passwordSchema = z.string().min(10).max(72);
const say = (message: string, ok = false): AuthState => ({ message, ok });
/** Only allows links inside this app after login. */
const safePath = (v: unknown) => (typeof v === "string" && /^\/(?![/\\])[\w\-/]*$/.test(v) ? v : "/projects");

export async function logIn(_: AuthState, form: FormData): Promise<AuthState> {
  const email = emailSchema.safeParse(String(form.get("email")).trim());
  if (!email.success) return say("Enter your email address.");
  const { error } = await (await db()).auth.signInWithPassword({ email: email.data, password: String(form.get("password")) });
  if (error?.code === "email_not_confirmed") return { ...say("Please confirm your email first. Type the code from our email, or ask for a new one."), code: { email: email.data, kind: "signup" } };
  if (!error) { const c = await db(), { data } = await c.auth.getUser(), { data: p } = await c.from("profiles").select("paused").eq("user_id", data.user?.id ?? "").maybeSingle(); if (p?.paused) { await c.auth.signOut(); return say("This account is paused. Please contact the person who runs this app."); } }
  if (error) return say(error.status === 429 ? "Too many tries. Please wait a few minutes." : error.code === "invalid_credentials" ? "That email and password do not match." : "We could not log you in. Please try again.");
  redirect(safePath(form.get("next")));
}
export async function signUp(_: AuthState, form: FormData): Promise<AuthState> {
  const email = emailSchema.safeParse(String(form.get("email")).trim()), password = passwordSchema.safeParse(form.get("password")), name = nameSchema.safeParse(form.get("name"));
  if (!name.success) return say("Enter your name.");
  if (!email.success) return say("Enter your email address.");
  if (!password.success) return say("Use a password with 10 to 72 letters, numbers or symbols.");
  const { error } = await (await db()).auth.signUp({ email: email.data, password: password.data, options: { data: { name: name.data } } });
  if (error) return say(error.status === 429 ? "Too many tries. Please wait a few minutes." : error.code === "weak_password" ? "Choose a stronger password." : "We could not create the account. Please try again.");
  return { ...say(`We sent a code to ${email.data}. If you already have an account, log in instead.`, true), code: { email: email.data, kind: "signup" } };
}
export async function forgotPassword(_: AuthState, form: FormData): Promise<AuthState> {
  const email = emailSchema.safeParse(String(form.get("email")).trim()); if (!email.success) return say("Enter your email address.");
  const { error } = await (await db()).auth.resetPasswordForEmail(email.data);
  if (error?.status === 429) return say("Too many tries. Please wait a few minutes.");
  return { ...say("If that address has an account, a code is on its way.", true), code: { email: email.data, kind: "recovery" } };
}
export async function setPassword(_: AuthState, form: FormData): Promise<AuthState> {
  const password = passwordSchema.safeParse(form.get("password")); if (!password.success) return say("Use a password with 10 to 72 letters, numbers or symbols.");
  const { error } = await (await db()).auth.updateUser({ password: password.data });
  if (error) return say(error.code === "same_password" ? "Choose a password you have not used here before." : "The password was not changed. Ask for a new code and try again.");
  redirect("/projects");
}
const kindOf = (v: unknown) => (v === "recovery" ? "recovery" : "signup") as "signup" | "recovery";
/** Checks the six-digit code from an email. */
export async function checkCode(_: AuthState, form: FormData): Promise<AuthState> {
  const email = emailSchema.safeParse(String(form.get("email")).trim()), token = String(form.get("code")).replace(/\s/g, ""), type = kindOf(form.get("kind"));
  if (!email.success) return say("Enter your email address."); if (!/^\d{6,8}$/.test(token)) return say("Type the 6 numbers from the email.");
  const { error } = await (await db()).auth.verifyOtp({ email: email.data, token, type });
  if (error) return say(error.status === 429 ? "Too many tries. Please wait a few minutes." : "That code is wrong or too old. Check it, or ask for a new one.");
  redirect(type === "recovery" ? "/reset" : "/projects");
}
export async function resendCode(_: AuthState, form: FormData): Promise<AuthState> {
  const email = emailSchema.safeParse(String(form.get("email")).trim()), type = kindOf(form.get("kind")); if (!email.success) return say("Enter your email address.");
  const auth = (await db()).auth, { error } = type === "recovery" ? await auth.resetPasswordForEmail(email.data) : await auth.resend({ type: "signup", email: email.data });
  if (error?.status === 429) return say("Please wait a minute before asking again.");
  return say("If that address is waiting for a code, a new one is on its way.", true);
}
export async function saveName(_: AuthState, form: FormData): Promise<AuthState> {
  const name = nameSchema.safeParse(form.get("name")); if (!name.success) return say("Enter your name."); const u = await requireUser();
  const { error } = await (await db()).from("profiles").update({ name: name.data }).eq("user_id", u.id); if (error) return say("Your name was not saved. Please try again."); revalidatePath("/account"); return say("Saved.", true);
}
/** An admin changes someone's role or pauses them. The database enforces every rule. */
export async function changePerson(_: AuthState, form: FormData): Promise<AuthState> {
  await requireAdmin(); const v = z.object({ user: z.uuid(), change: z.enum(["admin", "user", "pause", "resume"]) }).safeParse({ user: form.get("user"), change: form.get("change") }); if (!v.success) return say("That did not work. Please reload the page.");
  const c = v.data.change, { error } = await (await db()).rpc("admin_set_person", { p_user: v.data.user, p_role: c === "admin" || c === "user" ? c : null, p_paused: c === "pause" ? true : c === "resume" ? false : null });
  if (error) return say(error.code?.startsWith("P04") ? error.message : "That was not saved. Please try again."); revalidatePath("/admin"); return say("Saved.", true);
}
export async function logOut() { await (await db()).auth.signOut(); redirect("/login"); }
