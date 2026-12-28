// New password page.
import { AuthForm } from "@/components/auth-form";
import { Brand } from "@/components/ui";
import { ThemeToggle } from "@/components/theme-toggle";
import { requireUser } from "@/lib/supabase/server";
export const metadata = { title: "New password" };
export default async function Page() {
  await requireUser();
  return <main id="main" className="auth"><div className="col wide" style={{ width: "min(440px, 100%)" }}><div className="row"><Brand href="/login" /><div className="push"><ThemeToggle /></div></div><AuthForm kind="reset" /></div></main>;
}
