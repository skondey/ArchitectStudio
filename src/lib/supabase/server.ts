// Supabase client for server code. It acts as the logged-in user, so database
// security rules apply to every request.
import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { supabaseKey, supabaseUrl } from "../env";

export async function db() {
  const jar = await cookies();
  return createServerClient(supabaseUrl(), supabaseKey(), {
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (list) => { try { for (const { name, value, options } of list) jar.set(name, value, options); } catch { /* Pages cannot set cookies; proxy.ts refreshes them. */ } },
    },
  });
}
export const currentUser = cache(async () => (await (await db()).auth.getUser()).data.user);
export interface Profile { name: string; role: "user" | "admin"; paused: boolean }
export const currentProfile = cache(async (): Promise<Profile | null> => { const u = await currentUser(); if (!u) return null; const { data } = await (await db()).from("profiles").select("name,role,paused").eq("user_id", u.id).maybeSingle(); return data as Profile | null; });
export async function requireUser() { const u = await currentUser(); if (!u) redirect("/login"); const p = await currentProfile(); if (!p || p.paused) redirect("/login?notice=paused"); return u; }
/** For the admin page. The database checks again on every admin request. */
export async function requireAdmin() { const u = await requireUser(); if ((await currentProfile())?.role !== "admin") notFound(); return u; }
