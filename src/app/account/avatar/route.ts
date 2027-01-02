// Sends the logged-in person's own profile picture.
// The page's security policy only allows images from this app, so the picture is
// read from private storage here, as the person, and passed on. Nobody else's is reachable.
import { currentFullProfile } from "@/lib/profile-data";
import { currentUser, db } from "@/lib/supabase/server";

const TYPES: Record<string, string> = { png: "image/png", jpg: "image/jpeg", webp: "image/webp" };
const no = (status: number) => new Response(null, { status, headers: { "cache-control": "private, no-store" } });
export async function GET() {
  if (!(await currentUser())) return no(401);
  const path = (await currentFullProfile())?.avatar_path, type = path ? TYPES[path.split(".").pop() ?? ""] : undefined;
  if (!path || !type) return no(404);
  const { data, error } = await (await db()).storage.from("avatars").download(path);
  if (error || !data) return no(404);
  // The address carries the file name (?v=), so a new picture is a new address and can be kept for an hour.
  return new Response(data, { headers: { "content-type": type, "cache-control": "private, max-age=3600", "x-content-type-options": "nosniff", "content-security-policy": "default-src 'none'; sandbox" } });
}
