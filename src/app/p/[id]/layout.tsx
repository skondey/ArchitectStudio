// Header shared by every step of a project.
import Link from "next/link";
import { AccountLink } from "@/components/app-header";
import { Steps } from "@/components/steps";
import { ThemeToggle } from "@/components/theme-toggle";
import { Brand, LogOut, when } from "@/components/ui";
import { loadProject } from "@/lib/projects";
import { currentProfile } from "@/lib/supabase/server";
export default async function ProjectLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const p = await loadProject((await params).id), admin = (await currentProfile())?.role === "admin";
  return <><header className="top"><div className="bar"><Brand /><strong className="wrap">{p.name}</strong><span className="chip">Stage: Concept</span>{!p.canEdit && <span className="chip not_checked">View only</span>}{p.status === "archived" && <span className="chip not_checked">Archived</span>}<span className="small muted">Working draft {p.version}, saved {when(p.updatedAt)}</span><div className="row push">{admin && <Link className="btn quiet" href="/admin">Admin</Link>}<ThemeToggle /><Link className="btn" href={`/p/${p.id}/review`}>Comments and reviews</Link><LogOut /><AccountLink /></div></div><Steps id={p.id} /></header>{children}</>;
}
