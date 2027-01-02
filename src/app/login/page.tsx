// Log in page.
import { AuthForm } from "@/components/auth-form";
import { Brand } from "@/components/ui";
import { ThemeToggle } from "@/components/theme-toggle";

export const metadata = { title: "Log in" };
export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string; notice?: string }> }) {
  const q = await searchParams;
  return <main id="main" className="auth"><div className="col wide" style={{ width: "min(440px, 100%)" }}><div className="row"><Brand href="/login" /><div className="push"><ThemeToggle /></div></div><AuthForm kind="login" next={typeof q.next === "string" ? q.next : undefined} notice={q.notice === "paused" ? "This account is paused. Please contact the person who runs this app." : q.notice === "deleted" ? "Your account and its projects were deleted." : q.notice === "link" ? "That link has expired or was already used. Log in, or ask for a new link." : undefined} /></div></main>;
}
