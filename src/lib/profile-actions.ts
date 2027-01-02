"use server";
// Profile, picture, email, password and account deletion. Each action checks the
// session itself, validates its input and answers with { message, ok }.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { supabaseKey, supabaseUrl } from "./env";
import { contactSchema, checkImage, IMAGE_TYPES, passwordProblem, preferencesSchema, profileSchema } from "./profile-rules";
import { currentFullProfile } from "./profile-data";
import { db, requireUser } from "./supabase/server";

/** "pending" is the new address while an email change waits for its code. */
export interface ProfileState { message: string; ok: boolean; pending?: string }
const say = (message: string, ok = false, pending?: string): ProfileState => ({ message, ok, ...(pending ? { pending } : {}) });
const TRY_LATER = "Too many tries. Please wait a few minutes.", SAVE_FAILED = "That was not saved. Please try again.";
const emailSchema = z.email().max(200);
const refresh = () => revalidatePath("/", "layout");

// Profile fields ------------------------------------------------------------
const fieldsSchema = z.object({ name: z.string().trim().min(1, "Enter your name.").max(80, "Use a name of 80 characters or fewer."), ...profileSchema.shape, ...contactSchema.shape, ...preferencesSchema.shape }).partial();
/** Saves whichever profile fields the form sends. Unknown fields are ignored, and role is never accepted. */
export async function saveProfile(_: ProfileState, form: FormData): Promise<ProfileState> {
  const u = await requireUser();
  const parsed = fieldsSchema.safeParse(Object.fromEntries([...form.entries()].filter(([, v]) => typeof v === "string")));
  if (!parsed.success) return say(parsed.error.issues[0]?.message ?? "Check what you typed and try again.");
  if (!Object.keys(parsed.data).length) return say("There is nothing to save.");
  const { error } = await (await db()).from("profiles").update(parsed.data).eq("user_id", u.id);
  if (error) return say(SAVE_FAILED);
  refresh(); return say("Saved.", true);
}

// Picture -------------------------------------------------------------------
const toBytes = async (f: File) => new Uint8Array(await f.arrayBuffer());
/** Checks the bytes themselves, stores the picture in the person's own folder, then removes the old one. */
export async function uploadAvatar(_: ProfileState, form: FormData): Promise<ProfileState> {
  const u = await requireUser(), file = form.get("avatar");
  if (!(file instanceof File) || file.size === 0) return say("Choose a picture first.");
  if (file.size > 4 * 1024 * 1024) return say("That picture is larger than 4 MB. Choose a smaller one.");
  const found = checkImage(await toBytes(file)); if (!found.ok) return say(found.message);
  const t = IMAGE_TYPES[found.kind], path = `${u.id}/avatar-${crypto.randomUUID().replaceAll("-", "")}.${t.ext}`;
  const client = await db(), old = (await currentFullProfile())?.avatar_path ?? null;
  const put = await client.storage.from("avatars").upload(path, await toBytes(file), { contentType: t.mime, upsert: false, cacheControl: "3600" });
  if (put.error) return say("The picture was not saved. Please try again.");
  const { error } = await client.from("profiles").update({ avatar_path: path }).eq("user_id", u.id);
  if (error) { await client.storage.from("avatars").remove([path]); return say("The picture was not saved. Please try again."); }
  if (old && old !== path) await client.storage.from("avatars").remove([old]);
  refresh(); return say("Your picture was updated.", true);
}
export async function removeAvatar(): Promise<ProfileState> {
  const u = await requireUser(), client = await db(), old = (await currentFullProfile())?.avatar_path;
  if (!old) return say("You have no picture to remove.");
  const { error } = await client.from("profiles").update({ avatar_path: null }).eq("user_id", u.id);
  if (error) return say("The picture was not removed. Please try again.");
  await client.storage.from("avatars").remove([old]);
  refresh(); return say("Your picture was removed.", true);
}

// Email and password --------------------------------------------------------
/** Checks a password on a separate, throwaway connection, so the person's own session is left alone. */
async function passwordIsRight(email: string, password: string): Promise<"yes" | "no" | "limited"> {
  const c = createClient(supabaseUrl(), supabaseKey(), { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
  const { error } = await c.auth.signInWithPassword({ email, password });
  if (error) return error.status === 429 ? "limited" : "no";
  await c.auth.signOut({ scope: "local" }); return "yes";
}
const WRONG_PASSWORD = "That is not your current password.";
const passwordField = z.string().min(1).max(200);

/** Starts an email change. The current address stays the login until the new one is confirmed with a code. */
export async function changeEmail(_: ProfileState, form: FormData): Promise<ProfileState> {
  const u = await requireUser(), next = emailSchema.safeParse(String(form.get("email") ?? "").trim()), pw = passwordField.safeParse(form.get("password"));
  if (!next.success) return say("Enter the new email address.");
  if (!pw.success) return say("Type your current password.");
  if (!u.email || next.data.toLowerCase() === u.email.toLowerCase()) return say("That is already your email address.");
  const right = await passwordIsRight(u.email, pw.data); if (right === "limited") return say(TRY_LATER); if (right === "no") return say(WRONG_PASSWORD);
  const { error } = await (await db()).auth.updateUser({ email: next.data });
  // An address that belongs to someone else gets the same answer as a free one, so this form cannot be used to find out who has an account.
  if (error && error.code !== "email_exists") return say(error.status === 429 || error.code === "over_email_send_rate_limit" ? TRY_LATER : error.code === "email_address_invalid" ? "That email address cannot be used." : "We could not start the change. Please try again.");
  refresh(); return say(`If ${next.data} can be used, we sent it a code. We will keep ${u.email} as your login until you type that code below.`, true, next.data);
}
/** Types a code from the email-change message. `which` says whether it came to the new or the current address. */
export async function verifyEmailChange(_: ProfileState, form: FormData): Promise<ProfileState> {
  const u = await requireUser(), token = String(form.get("code") ?? "").replace(/\s/g, ""), which = form.get("which") === "current" ? "current" : "new";
  if (!/^\d{6,8}$/.test(token)) return say("Type the 6 numbers from the email.", false, String(form.get("pending") ?? "") || undefined);
  const pending = u.new_email ?? emailSchema.safeParse(String(form.get("pending") ?? "").trim()).data;
  if (!pending || !u.email) return say("There is no email change waiting. Start again.");
  const { error } = await (await db()).auth.verifyOtp({ email: which === "current" ? u.email : pending, token, type: "email_change" });
  if (error) return say(error.status === 429 ? TRY_LATER : "That code is wrong or too old. Check it, or start the change again.", false, pending);
  const after = (await (await db()).auth.getUser()).data.user; refresh();
  return after?.new_email ? say(`That code is correct. ${after.new_email} is confirmed once the code sent to your other address is typed too.`, true, after.new_email) : say(`Your email address is now ${after?.email ?? pending}.`, true);
}
export async function changePassword(_: ProfileState, form: FormData): Promise<ProfileState> {
  const u = await requireUser(), current = String(form.get("current") ?? ""), next = String(form.get("next") ?? ""), again = String(form.get("again") ?? "");
  const problem = passwordProblem(current, next, again); if (problem) return say(problem);
  if (!u.email) return say("Your password could not be changed.");
  const right = await passwordIsRight(u.email, current); if (right === "limited") return say(TRY_LATER); if (right === "no") return say(WRONG_PASSWORD);
  const client = await db(), { error } = await client.auth.updateUser({ password: next });
  if (error) return say(error.code === "same_password" ? "Choose a password different from your current one." : error.code === "weak_password" ? "Choose a stronger password." : "Your password was not changed. Please try again.");
  const out = await client.auth.signOut({ scope: "others" });
  return say(out.error ? "Your password was changed. We could not log out your other devices." : "Your password was changed. Any other devices were logged out.", true);
}

// Deleting the account ------------------------------------------------------
/** Removes every stored object directly inside one folder. Stops with an error if a removal fails. */
async function emptyFolder(client: SupabaseClient, bucket: string, folder: string): Promise<boolean> {
  for (let round = 0; round < 200; round++) {
    const { data, error } = await client.storage.from(bucket).list(folder, { limit: 100 }); if (error) return false;
    const names = (data ?? []).filter((o) => o.id).map((o) => `${folder}/${o.name}`); if (!names.length) return true;
    if ((await client.storage.from(bucket).remove(names)).error) return false;
  }
  return false;
}
/** Deletes the account after the person types their email and password. Files go first, then the account. */
export async function deleteAccount(_: ProfileState, form: FormData): Promise<ProfileState> {
  const u = await requireUser(), typed = String(form.get("email") ?? "").trim().toLowerCase(), pw = passwordField.safeParse(form.get("password"));
  if (!u.email || typed !== u.email.toLowerCase()) return say("Type your account email exactly as shown to confirm.");
  if (!pw.success) return say("Type your password.");
  const right = await passwordIsRight(u.email, pw.data); if (right === "limited") return say(TRY_LATER); if (right === "no") return say("That password is not right. Nothing was deleted.");
  const client = await db(), block = await client.rpc("my_account_deletion_block");
  if (block.error) return say("We could not check your account. Nothing was deleted.");
  if (block.data) return say(String(block.data));
  // Stored files first: the database cannot remove them itself.
  const { data: owned } = await client.from("projects").select("id").eq("owner_id", u.id);
  const { data: mine } = await client.from("files").select("path").eq("uploaded_by", u.id);
  const stale = "Some files could not be removed, so your account was not deleted. Please try again.";
  for (const p of owned ?? []) if (!(await emptyFolder(client, "project-files", String(p.id)))) return say(stale);
  const paths = (mine ?? []).map((f) => String(f.path));
  for (let i = 0; i < paths.length; i += 100) if ((await client.storage.from("project-files").remove(paths.slice(i, i + 100))).error) return say(stale);
  if (!(await emptyFolder(client, "avatars", u.id))) return say(stale);
  const { error } = await client.rpc("delete_my_account");
  if (error) return say(error.code === "P0403" ? error.message : "Your account could not be deleted. Some of your files may already be gone. Please try again.");
  await client.auth.signOut({ scope: "local" });
  redirect("/login?notice=deleted");
}
