// Supabase client for server code. It acts as the logged-in user, so database
// security rules apply to every request.
import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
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
export async function requireUser() { const u = await currentUser(); if (!u) redirect("/login"); return u; }
