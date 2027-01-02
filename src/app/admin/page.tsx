// Admin: people who use the app. Admins never see anyone's designs here.
import Link from "next/link";
import { PersonActions } from "@/components/account-forms";
import { AppHeader } from "@/components/app-header";
import { PageHead, when } from "@/components/ui";
import { db, requireAdmin } from "@/lib/supabase/server";

export const metadata = { title: "Admin" };
interface Person { user_id: string; email: string; name: string; role: string; paused: boolean; confirmed: boolean; joined_at: string; last_seen: string | null; projects: number; ai_calls: number; total: number }
export default async function Admin({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const me = await requireAdmin(), sp = await searchParams, q = (typeof sp.q === "string" ? sp.q : "").trim().slice(0, 80), page = Math.min(10_000, Math.max(0, Math.floor(Number(sp.page)) || 0));
  const { data, error } = await (await db()).rpc("admin_people", { p_search: q, p_offset: page * 50 }); if (error) throw new Error("The accounts could not be loaded.");
  const people = data as Person[], total = Number(people[0]?.total ?? 0), link = (n: number) => `/admin?${new URLSearchParams({ ...(q ? { q } : {}), page: String(n) })}`;
  return <><AppHeader admin /><main id="main" className="main"><PageHead title="Accounts">Choose who is an admin, and pause accounts. You cannot see other people&apos;s designs.</PageHead>
    <form className="row" role="search"><label className="field" style={{ flex: "1 1 260px", maxWidth: 420 }}><span className="sr">Search by name or email</span><input name="q" type="search" placeholder="Search by name or email" defaultValue={q} /></label><button className="btn">Search</button>{people.length > 0 && <span className="muted">{total} {total === 1 ? "account" : "accounts"}</span>}</form>
    {people.length ? <ul className="plain col people">{people.map((p) => <li key={p.user_id} className="card person">
      <div className="col tight"><strong className="wrap">{p.name || "No name given"}{p.user_id === me.id ? " (you)" : ""}</strong><span className="wrap muted">{p.email}</span><span className="row" style={{ gap: 6 }}><span className={`chip ${p.role === "admin" ? "pass" : "not_applicable"}`}>{p.role === "admin" ? "Admin" : "User"}</span>{p.paused && <span className="chip fail">Paused</span>}{!p.confirmed && <span className="chip needs_input">Email not confirmed</span>}</span></div>
      <div className="small muted col" style={{ gap: 2 }}><span>Joined {when(p.joined_at)}</span><span>{p.last_seen ? `Last log in ${when(p.last_seen)}` : "Has not logged in"}</span><span>{p.projects} {Number(p.projects) === 1 ? "project" : "projects"}, {p.ai_calls} AI requests in 30 days</span></div>
      <PersonActions key={`${p.role}${p.paused}`} user={p.user_id} label={p.email} role={p.role} paused={p.paused} self={p.user_id === me.id} />
    </li>)}</ul> : <p className="card">No account matches that.</p>}
    <div className="row">{page > 0 && <Link className="btn" href={link(page - 1)}>Newer accounts</Link>}{(page + 1) * 50 < total && <Link className="btn" href={link(page + 1)}>Older accounts</Link>}</div></main></>;
}
