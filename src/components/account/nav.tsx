// The left card: who you are, the sections, and sign out.
import Link from "next/link";
import type { ReactNode } from "react";
import { logOut } from "@/lib/auth-actions";

export const SECTIONS = [
  { id: "profile", label: "Personal profile", title: "Personal profile", about: "A few details that make the workspace yours." },
  { id: "contact", label: "Contact details", title: "Contact details", about: "How to reach you, and where you are." },
  { id: "security", label: "Email & password", title: "Email & password", about: "Manage your way into the studio." },
  { id: "preferences", label: "Preferences", title: "Preferences", about: "Units and currency for your work." },
  { id: "data", label: "Data & account", title: "Data & account", about: "Download what we hold, or delete your account." },
] as const;
export type SectionId = (typeof SECTIONS)[number]["id"];

export function AccountNav({ current, name, kind, picture }: { current: SectionId; name: string; kind: string; picture: ReactNode }) {
  return <aside className="acct-side">
    <div className="acct-who">{picture}<div><strong className="wrap">{name || "Your account"}</strong><span className="acct-hint">{kind}</span></div></div>
    <nav aria-label="Account sections"><ul>
      {SECTIONS.map((s) => <li key={s.id}><Link href={`/account?section=${s.id}`} aria-current={s.id === current ? "page" : undefined} scroll={false}>{s.label}</Link></li>)}
      <li><form action={logOut}><button type="submit">Sign out</button></form></li>
    </ul></nav>
  </aside>;
}
