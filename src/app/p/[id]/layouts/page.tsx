// Step 4: compare layouts made from the same confirmed brief.
import Link from "next/link";
import { runChecks } from "@/checks/run";
import { ChooseLayout } from "@/components/choose-layout";
import { DrawingView, PageHead } from "@/components/ui";
import { buildingExtent, floorPlan } from "@/drawings/drawings";
import { loadProject } from "@/lib/projects";
import { generateModel, LAYOUTS } from "@/model/generate";
export const metadata = { title: "Explore layouts" };
export default async function Layouts({ params }: { params: Promise<{ id: string }> }) {
  const p = await loadProject((await params).id);
  if (!p.brief.confirmed) return <main id="main" className="main"><PageHead title="Explore layouts" /><div className="card col"><h2>Confirm your brief first</h2><p className="muted">Layouts are drawn only from a brief you have checked.</p><div><Link className="btn go" href={`/p/${p.id}/describe`}>Go to the brief</Link></div></div></main>;
  const options = LAYOUTS.map((l) => {
    try { const m = generateModel(p.brief, l.kind), e = buildingExtent(m); return { l, m, e, total: m.levels.reduce((n, v) => n + v.width * v.depth, 0) - (m.courtyard ? m.courtyard.w * m.courtyard.d * m.levels.filter((v) => v.index >= 0).length : 0), fails: runChecks(m, p.brief, p.site).checks.filter((c) => c.status === "fail") }; }
    catch (e) { return { l, error: e instanceof Error ? e.message : "This layout could not be made." }; }
  });
  return <main id="main" className="main"><PageHead title="Compare layouts">All of them use the same brief. Pick one to start from, then change it as you like.</PageHead>
    {p.model && p.briefChanged && <p className="note warn">Your brief changed after the current design was made. Choose a layout to use the new brief, or keep your design as it is.</p>}
    <div className="grid" style={{ "--min": "360px" } as React.CSSProperties}>{options.map((o) => <article key={o.l.kind} className="card col"><div className="row"><h2>{o.l.name}</h2>{p.model?.layout === o.l.kind && <span className="chip">Current design</span>}</div>
      {"m" in o && o.m ? <><div className="canvas" style={{ aspectRatio: "4 / 3", display: "flex" }}><DrawingView d={floorPlan(o.m, o.m.levels.find((v) => v.index === 0)!.id)} style={{ height: "100%" }} /></div><p>{o.l.about}</p>
        <dl className="small" style={{ display: "grid", gridTemplateColumns: "auto auto", gap: "4px 14px" }}><dt className="muted">Ground covered, with parking</dt><dd>{o.e.w.toFixed(1)} × {o.e.d.toFixed(1)} m</dd><dt className="muted">Total floor area</dt><dd>{Math.round(o.total).toLocaleString("en-US")} m²</dd><dt className="muted">Floors</dt><dd>{o.m.levels.length}</dd></dl>
        {o.fails.length > 0 && <div className="note bad small">{o.fails.map((f) => <p key={f.id}><strong>{f.title}: fail.</strong> {f.found}</p>)}</div>}
        <div style={{ marginTop: "auto" }}><ChooseLayout id={p.id} version={p.version} kind={o.l.kind} name={o.l.name} replaces={Boolean(p.model)} disabled={!p.canEdit} /></div></> : <p className="note warn">{o.error}</p>}
    </article>)}</div></main>;
}
