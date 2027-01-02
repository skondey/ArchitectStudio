// The dashboard: all projects the user owns or was invited to.
import Link from "next/link";
import { ProjectActions } from "@/components/project-actions";
import { AppHeader } from "@/components/app-header";
import { PageHead, when } from "@/components/ui";
import { currentProfile, db, requireUser } from "@/lib/supabase/server";

export const metadata = { title: "Your projects" };
export default async function Projects({ searchParams }: { searchParams: Promise<{ q?: string; show?: string }> }) {
  const user = await requireUser(), sp = await searchParams, archived = sp.show === "archived", q = (typeof sp.q === "string" ? sp.q : "").trim().slice(0, 80);
  let query = (await db()).from("projects").select("id,name,version,updated_at,owner_id,head,type:brief->>typeLabel,storeys:brief->storeys,confirmed:brief->confirmed").eq("status", archived ? "archived" : "active").order("updated_at", { ascending: false }).limit(200);
  if (q) query = query.ilike("name", `%${q.replace(/[\\%_]/g, "\\$&")}%`);
  const { data, error } = await query; if (error) throw new Error("Projects could not be loaded.");
  return <><AppHeader admin={(await currentProfile())?.role === "admin"} /><main id="main" className="main">
    <div className="row"><PageHead title={archived ? "Archived projects" : "Your projects"} /><Link className="btn go push" href="/new">New project</Link></div>
    <form className="row" role="search"><label className="field" style={{ flex: "1 1 260px", maxWidth: 420 }}><span className="sr">Search by name</span><input name="q" type="search" placeholder="Search by name" defaultValue={q} /></label>{archived && <input type="hidden" name="show" value="archived" />}<button className="btn">Search</button><Link className="btn quiet" href={archived ? "/projects" : "/projects?show=archived"}>{archived ? "Show active projects" : "Show archived projects"}</Link></form>
    {data.length ? <ul className="grid plain">{data.map((p) => <li key={p.id} className="card col">
      <div className="col tight"><h2 className="wrap"><Link href={`/p/${p.id}`}>{p.name}</Link></h2><p className="muted">{String(p.type)}, {String(p.storeys)} {Number(p.storeys) > 1 ? "storeys" : "storey"}</p><p className="small muted">Changed {when(p.updated_at)}</p></div>
      <div className="row"><span className="chip">Stage: Concept</span><span className="chip not_checked">{p.head !== null ? "Design started" : p.confirmed ? "Brief confirmed" : "Writing the brief"}</span>{p.owner_id !== user.id && <span className="chip not_applicable">Shared with you</span>}</div>
      <ProjectActions id={p.id} name={p.name} version={p.version} archived={archived} owner={p.owner_id === user.id} />
    </li>)}</ul> : <div className="card col"><h2>{q ? "No projects match that name" : archived ? "Nothing is archived" : "Start your first project"}</h2><p className="muted">{q ? "Try a shorter word." : archived ? "Projects you archive appear here." : "Pick a building type, or describe any building in your own words."}</p>{!q && !archived && <div><Link className="btn go" href="/new">New project</Link></div>}</div>}
  </main></>;
}
