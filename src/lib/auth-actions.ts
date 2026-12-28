"use server";
// Sign-up, login and password actions, handled by Supabase Auth.
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "./supabase/server";

export interface AuthState { message: string; ok: boolean }
const emailSchema = z.email().max(200), passwordSchema = z.string().min(10).max(72);
const say = (message: string, ok = false): AuthState => ({ message, ok });
/** Only allows links inside this app after login. */
const safePath = (v: unknown) => (typeof v === "string" && /^\/(?![/\\])[\w\-/]*$/.test(v) ? v : "/projects");

export async function logIn(_: AuthState, form: FormData): Promise<AuthState> {
  const email = emailSchema.safeParse(String(form.get("email")).trim());
  if (!email.success) return say("Enter your email address.");
  const { error } = await (await db()).auth.signInWithPassword({ email: email.data, password: String(form.get("password")) });
  if (error?.code === "email_not_confirmed") return say("Please confirm your email first. Look for our message in your inbox.");
  if (error) return say(error.status === 429 ? "Too many tries. Please wait a few minutes." : error.code === "invalid_credentials" ? "That email and password do not match." : "We could not log you in. Please try again.");
  redirect(safePath(form.get("next")));
}
export async function signUp(_: AuthState, form: FormData): Promise<AuthState> {
  const email = emailSchema.safeParse(String(form.get("email")).trim()), password = passwordSchema.safeParse(form.get("password"));
  if (!email.success) return say("Enter your email address.");
  if (!password.success) return say("Use a password with 10 to 72 letters, numbers or symbols.");
  const { error } = await (await db()).auth.signUp({ email: email.data, password: password.data });
  if (error) return say(error.status === 429 ? "Too many tries. Please wait a few minutes." : error.code === "weak_password" ? "Choose a stronger password." : "We could not create the account. Please try again.");
  return say(`Check ${email.data} for a link to confirm your email. If you already have an account, log in instead.`, true);
}
export async function forgotPassword(_: AuthState, form: FormData): Promise<AuthState> {
  const email = emailSchema.safeParse(String(form.get("email")).trim()); if (!email.success) return say("Enter your email address.");
  const { error } = await (await db()).auth.resetPasswordForEmail(email.data);
  if (error?.status === 429) return say("Too many tries. Please wait a few minutes.");
  return say("If that address has an account, a reset link is on its way.", true);
}
export async function setPassword(_: AuthState, form: FormData): Promise<AuthState> {
  const password = passwordSchema.safeParse(form.get("password")); if (!password.success) return say("Use a password with 10 to 72 letters, numbers or symbols.");
  const { error } = await (await db()).auth.updateUser({ password: password.data });
  if (error) return say(error.code === "same_password" ? "Choose a password you have not used here before." : "The password was not changed. Ask for a new reset link and try again.");
  redirect("/projects");
}
export async function logOut() { await (await db()).auth.signOut(); redirect("/login"); }
