"use client";
// Live numbers and suggestions beside the drawing.
import { useMemo, useState } from "react";
import { metrics, suggestions } from "@/model/coach";
import type { Edit } from "@/model/edit";
import type { BuildingModel, Site } from "@/model/schema";
import { areaText, type Units } from "@/model/units";
import type { Selection } from "./selection";

const pct = (v: number) => `${Math.round(v * 100)}%`;
export function MetricsBar({ m, site, units, id }: { m: BuildingModel; site: Site; units: Units; id: string }) {
  const n = useMemo(() => metrics(m, site), [m, site]), key = `architectstudio-rate-${id}`, [rate, setRate] = useState(() => { try { return typeof window === "undefined" ? "" : localStorage.getItem(key) ?? ""; } catch { return ""; } }), cost = Number(rate.replace(/[^\d.]/g, "")) * (units === "imperial" ? n.gross / 0.09290304 : n.gross);
  const cells: [string, string, string][] = [["Floor area", areaText(n.gross, units, 0), "All floors"], ["Usable", pct(n.useful), "Rooms as a share of all floor area. The rest is halls, stairs and lifts."], ["Footprint", areaText(n.footprint, units, 0), "Ground covered by the building"], ["Glazing", pct(n.glazing), "Windows as a share of the outside walls"], ["Plot covered", n.coverage === null ? "Add plot" : pct(n.coverage), "Footprint divided by the plot area"], ["Floor area ratio", n.far === null ? "Add plot" : n.far.toFixed(2), "Floor area above ground divided by the plot area"]];
  return <dl className="metrics">{cells.map(([t, v, why]) => <div key={t} title={why}><dt>{t}</dt><dd>{v}</dd></div>)}<div><dt><label htmlFor="rate">Your cost per {units === "imperial" ? "ft²" : "m²"}</label></dt><dd className="row" style={{ gap: 6, flexWrap: "nowrap" }}><input id="rate" inputMode="decimal" value={rate} placeholder="Type a rate" onChange={(e) => { setRate(e.target.value); try { localStorage.setItem(key, e.target.value); } catch { /* kept until the page closes */ } }} />{cost > 0 && <span title="Your rate times the floor area. Not a quotation.">≈ {Math.round(cost).toLocaleString("en-GB")}</span>}</dd></div></dl>;
}
export function Coach({ m, commit, onSelect, canEdit }: { m: BuildingModel; commit: (e: Edit[]) => void; onSelect: (s: Selection) => void; canEdit: boolean }) {
  const [hidden, setHidden] = useState<string[]>([]), all = useMemo(() => suggestions(m), [m]), list = all.filter((t) => !hidden.includes(t.id));
  return <section className="card col tight" aria-labelledby="coach"><h2 id="coach">Suggestions</h2>{list.length ? <ul className="plain col">{list.slice(0, 4).map((t) => <li key={t.id} className="col tight"><strong>{t.title}</strong><span className="small muted">{t.why}</span>{canEdit && <div className="row" style={{ gap: 6 }}><button type="button" className="btn slim" onClick={() => { commit(t.edits); if (t.roomId) onSelect(`room:${t.roomId}`); }}>Do it</button><button type="button" className="btn slim quiet" onClick={() => setHidden([...hidden, t.id])}>Not now</button></div>}</li>)}</ul> : <p className="muted small">Nothing to suggest right now.</p>}{list.length > 4 && <p className="small muted">{list.length - 4} more after these.</p>}<p className="small muted">Common design guidance, not a building code.</p></section>;
}
