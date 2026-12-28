// Reset password page.
import { AuthForm } from "@/components/auth-form";
import { Brand } from "@/components/ui";
import { ThemeToggle } from "@/components/theme-toggle";

export const metadata = { title: "Reset password" };
export default async function Page() {
  return <main id="main" className="auth"><div className="col wide" style={{ width: "min(440px, 100%)" }}><div className="row"><Brand href="/login" /><div className="push"><ThemeToggle /></div></div><AuthForm kind="forgot" /></div></main>;
}
