// Type the code from a confirmation or password email.
import { CodeForm } from "@/components/auth-form";
import { ThemeToggle } from "@/components/theme-toggle";
import { Brand } from "@/components/ui";

export const metadata = { title: "Type your code" };
export default async function Page({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  const kind = (await searchParams).kind === "recovery" ? "recovery" : "signup";
  return <main id="main" className="auth"><div className="col wide" style={{ width: "min(440px, 100%)" }}><div className="row"><Brand href="/login" /><div className="push"><ThemeToggle /></div></div><CodeForm kind={kind} /></div></main>;
}
