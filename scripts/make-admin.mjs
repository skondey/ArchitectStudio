// Makes an existing, confirmed account an admin.
// Local:  npm run make-admin -- person@example.com
// Hosted: set SUPABASE_URL and SUPABASE_SECRET_KEY in your terminal first.
import { execSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";

const email = process.argv[2]?.trim();
if (!email || !email.includes("@")) { console.error("Give the email of an account: npm run make-admin -- person@example.com"); process.exit(1); }
let url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SECRET_KEY;
if (!url || !key) {
  try {
    const status = execSync("npx --no-install supabase status -o env", { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }), read = (k) => new RegExp(`^${k}="?([^"\\r\\n]+)`, "m").exec(status)?.[1];
    url = read("API_URL"); key = read("SECRET_KEY");
  } catch { /* reported below */ }
}
if (!url || !key) { console.error("Local Supabase is not running. Start Docker Desktop, then run: npm run db:start"); process.exit(1); }
const { data, error } = await createClient(url, key, { auth: { persistSession: false } }).rpc("make_admin", { p_email: email });
if (error) { console.error(`This did not work: ${error.message}`); process.exitCode = 1; }
else if (!data) { console.error("No confirmed account uses that email. Sign up in the app and confirm the email first."); process.exitCode = 1; }
else console.log("Done. That account is now an admin. Open /admin in the app.");
