// Downloads the logged-in person's own data as one JSON file.
import { exportAccount } from "@/lib/account-export";
import { currentProfile, currentUser, db } from "@/lib/supabase/server";

const no = (status: number, message: string) => new Response(message, { status, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "private, no-store" } });
export async function GET() {
  const user = await currentUser(); if (!user) return no(401, "Please log in.");
  if ((await currentProfile())?.paused) return no(403, "This account is paused.");
  try {
    const data = await exportAccount(await db(), user), day = data.exportedAt.slice(0, 10);
    // Same safe headers as the project export: a download, never shown inline, never cached or sniffed.
    return new Response(JSON.stringify(data, null, 1), { headers: { "content-type": "application/json", "content-disposition": `attachment; filename="architectstudio-my-data-${day}.json"`, "cache-control": "private, no-store", "x-content-type-options": "nosniff" } });
  } catch { return no(500, "Your data could not be collected. Please try again."); }
}
