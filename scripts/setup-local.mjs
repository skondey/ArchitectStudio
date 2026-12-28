// Fills .env.local with the local Supabase address and public key.
// It keeps every other line, so a Claude API key you added is never touched.
import { execSync } from "node:child_process";
import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";

if (!existsSync(".env.local")) copyFileSync(".env.example", ".env.local");
let status;
try { status = execSync("npx --no-install supabase status -o env", { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }); }
catch { console.error("Local Supabase is not running. Start Docker Desktop, then run: npm run db:start"); process.exit(1); }
const read = (k) => new RegExp(`^${k}="?([^"\\r\\n]+)`, "m").exec(status)?.[1];
let env = readFileSync(".env.local", "utf8");
for (const [name, value] of [["NEXT_PUBLIC_SUPABASE_URL", read("API_URL")], ["NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", read("PUBLISHABLE_KEY")]]) {
  if (!value) { console.error(`Could not read ${name} from Supabase.`); process.exit(1); }
  env = new RegExp(`^${name}=.*$`, "m").test(env) ? env.replace(new RegExp(`^${name}=.*$`, "m"), `${name}=${value}`) : `${env}\n${name}=${value}\n`;
}
writeFileSync(".env.local", env);
console.log("Ready. Settings are in .env.local. Start the app with: npm run dev");
