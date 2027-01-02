// Step 4: compare layouts made from the same confirmed brief.
// The alternatives are generated here on the server and differ in how the rooms are arranged.
import Link from "next/link";
import { runChecks } from "@/checks/run";
import { ChooseLayout } from "@/components/choose-layout";
import { DrawingView, PageHead } from "@/components/ui";
import { buildingExtent, floorPlan } from "@/drawings/drawings";
import { loadProject } from "@/lib/projects";
import { generateAlternatives, type Alternatives } from "@/model/alternatives";
import type { BuildingModel } from "@/model/schema";
export const metadata = { title: "Explore layouts" };
/** True when the saved design still has exactly the rooms of this alternative. */
const same = (a: BuildingModel | null, b: BuildingModel) => !!a && a.rooms.length === b.rooms.length && a.rooms.every((r, i) => r.name === b.rooms[i].name && r.x === b.rooms[i].x && r.y === b.rooms[i].y && r.w === b.rooms[i].w && r.d === b.rooms[i].d && r.levelId === b.rooms[i].levelId);
export default async function Layouts({ params }: { params: Promise<{ id: string }> }) {
  const p = await loadProject((await params).id);
  if (!p.brief.confirmed) return <main id="main" className="main"><PageHead title="Explore layouts" /><div className="card col"><h2>Confirm your brief first</h2><p className="muted">Layouts are drawn only from a brief you have checked.</p><div><Link className="btn go" href={`/p/${p.id}/describe`}>Go to the brief</Link></div></div></main>;
  let found: Alternatives | null = null, failure = "";
  try { found = generateAlternatives(p.brief, p.site); } catch (e) { failure = e instanceof Error ? e.message : "The layouts could not be made."; }
  const options = (found?.alternatives ?? []).map((a) => ({ a, e: buildingExtent(a.model), total: a.model.levels.reduce((n, v) => n + v.width * v.depth, 0) - (a.model.courtyard ? a.model.courtyard.w * a.model.courtyard.d * a.model.levels.filter((v) => v.index >= 0).length : 0), fails: runChecks(a.model, p.brief, p.site).checks.filter((c) => c.status === "fail") }));
  return <main id="main" className="main"><PageHead title="Compare layouts">Each layout keeps every room in your brief at close to the size you asked for, and they arrange the rooms differently. Pick one to start from, then change it as you like.{found && ` ${found.feasible} of ${found.considered} plans tried met the brief.`}</PageHead>
    {p.model && p.briefChanged && <p className="note warn">Your brief changed after the current design was made. Choose a layout to use the new brief, or keep your design as it is.</p>}
    {failure && <p className="note warn">{failure}</p>}
    {found?.shortfall && <div className="note warn col"><p>{found.shortfall}</p><div><Link className="btn" href={`/p/${p.id}/describe`}>Change the brief</Link></div></div>}
    <div className="grid" style={{ "--min": "360px" } as React.CSSProperties}>{options.map(({ a, e, total, fails }) => <article key={a.key} className="card col"><div className="row"><h2>{a.name}</h2>{same(p.model, a.model) && <span className="chip">Current design</span>}</div>
      <div className="canvas" style={{ aspectRatio: "4 / 3", display: "flex" }}><DrawingView d={floorPlan(a.model, a.model.levels.find((v) => v.index === 0)!.id)} style={{ height: "100%" }} /></div><p>{a.summary}</p>
      <dl className="small" style={{ display: "grid", gridTemplateColumns: "auto auto", gap: "4px 14px" }}><dt className="muted">Ground covered, with parking</dt><dd>{e.w.toFixed(1)} × {e.d.toFixed(1)} m</dd><dt className="muted">Total floor area</dt><dd>{Math.round(total).toLocaleString("en-US")} m²</dd><dt className="muted">Usable rooms</dt><dd>{Math.round(a.metrics.netArea).toLocaleString("en-US")} m²</dd><dt className="muted">Corridors, stairs and halls</dt><dd>{Math.round(a.metrics.circulation * 100)}% of floor area</dd><dt className="muted">Outside wall, ground floor</dt><dd>{Math.round(a.metrics.wall)} m</dd><dt className="muted">Floors</dt><dd>{a.model.levels.length}</dd></dl>
      {a.differences.length > 0 && <div className="small"><strong>How it differs from the others</strong><ul>{a.differences.map((d) => <li key={d}>{d}</li>)}</ul></div>}
      {fails.length > 0 && <div className="note bad small">{fails.map((f) => <p key={f.id}><strong>{f.title}: fail.</strong> {f.found}</p>)}</div>}
      <div style={{ marginTop: "auto" }}><ChooseLayout id={p.id} version={p.version} kind={a.key} name={a.name} replaces={Boolean(p.model)} disabled={!p.canEdit} /></div>
    </article>)}</div></main>;
}
