// Reads the whole profile of the logged-in person, for the account page and the avatar.
import "server-only";
import { cache } from "react";
import { PROFILE_COLUMNS } from "./profile-rules";
import { currentUser, db } from "./supabase/server";

export interface FullProfile {
  name: string; role: "user" | "admin"; paused: boolean; profession: string; company: string; phone: string; phone_alt: string; country: string;
  address_line: string; city: string; region: string; postal_code: string; units: "auto" | "metric" | "imperial"; currency: string; avatar_path: string | null;
}
export const currentFullProfile = cache(async (): Promise<FullProfile | null> => {
  const u = await currentUser(); if (!u) return null;
  const { data } = await (await db()).from("profiles").select(PROFILE_COLUMNS).eq("user_id", u.id).maybeSingle();
  return data as FullProfile | null;
});
