// Step 7: the drawing list and downloads.
import Link from "next/link";
import { SaveRevision } from "@/components/save-revision";
import { DrawingView, PageHead, when } from "@/components/ui";
import { sheetList } from "@/drawings/drawings";
import { loadProject } from "@/lib/projects";
import { db } from "@/lib/supabase/server";
export const metadata = { title: "Export" };
const FILES: [string, string][] = [["pdf", "Drawings (PDF)"], ["rooms", "Room list (CSV)"], ["openings", "Doors and windows (CSV)"], ["footings", "Footings (CSV)"], ["fixtures", "Plumbing fixtures (CSV)"], ["circuits", "Electrical circuits (CSV)"], ["columns", "Columns (CSV)"], ["escape", "Escape distances (CSV)"], ["ventilation", "Ventilation (CSV)"], ["json", "Project data (JSON)"]];
export default async function Export({ params }: { params: Promise<{ id: string }> }) {
  const p = await loadProject((await params).id);
  if (!p.model) return <main id="main" className="main"><PageHead title="Export" /><div className="card col"><h2>Choose a layout first</h2><p className="muted">There is nothing to export yet.</p><div><Link className="btn go" href={`/p/${p.id}/layouts`}>Go to layouts</Link></div></div></main>;
  const { data: revs, error } = await (await db()).from("revisions").select("id,number,note,created_at").eq("project_id", p.id).order("number", { ascending: false }); if (error) throw new Error("Revisions could not be loaded.");
  const sheets = sheetList(p.model, p.site), links = (rev?: number) => <div className="row">{FILES.map(([f, n]) => <a key={f} className={`btn ${!rev && f === "pdf" ? "go" : ""}`} href={`/p/${p.id}/export/file?format=${f}${rev ? `&rev=${rev}` : ""}`} download aria-label={`${n}, ${rev ? `revision ${rev}` : "working draft"}`}>{n}</a>)}</div>;
  return <main id="main" className="main"><PageHead title="Export your concept">Good for planning talks and briefing professionals. Not for construction.</PageHead>
    <div className="split"><div className="col wide"><section className="card col"><h2>Working draft {p.version}</h2><p className="muted">Every sheet is marked “Concept only. Not for construction.”</p>{links()}</section>
      {p.canEdit && <SaveRevision key={p.version} id={p.id} version={p.version} />}
      <section className="card col"><h2>Saved revisions</h2>{revs.length ? <ul className="plain col wide">{revs.map((r) => <li key={r.id} className="col tight"><div><strong>Revision {r.number}</strong> <span className="muted">{when(r.created_at)}</span>{r.note && <p className="wrap">{r.note}</p>}</div>{links(r.number)}</li>)}</ul> : <p className="muted">Save a revision to keep a copy that never changes.</p>}</section></div>
    <section className="card flush" aria-labelledby="sheets"><h2 id="sheets">Drawing list</h2><div className="scroll" tabIndex={0} role="region" aria-label="Drawing list"><table><thead><tr><th>Sheet</th><th>Title</th><th>Status</th></tr></thead><tbody>{sheets.map((s) => <tr key={s.number}><td>{s.number}</td><th scope="row">{s.title}{s.drawing && s.number === "A-101" && <div className="paper canvas" style={{ marginTop: 8, maxWidth: 360 }}><DrawingView hidden d={s.drawing} /></div>}</th><td>{s.drawing ? <span className="chip">Included</span> : <><span className="chip needs_input">Missing</span><br /><span className="small muted">{s.missing}</span></>}</td></tr>)}</tbody></table></div></section></div></main>;
}
