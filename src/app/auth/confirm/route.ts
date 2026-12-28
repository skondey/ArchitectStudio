// Handles the links in confirmation and password reset emails.
import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams, token = q.get("token_hash"), type = q.get("type");
  const to = (path: string) => NextResponse.redirect(new URL(path, request.nextUrl.origin));
  if (!token || (type !== "signup" && type !== "recovery" && type !== "email_change")) return to("/login?notice=link");
  const { error } = await (await db()).auth.verifyOtp({ token_hash: token, type });
  if (error) return to("/login?notice=link");
  return to(type === "recovery" ? "/reset" : "/projects");
}
