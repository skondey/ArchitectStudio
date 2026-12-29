"use client";
// The ground data on the Site page: the allowable bearing pressure, the founding
// depth, water and the layers. Numbers are typed in, or read from a ground report
// and then confirmed by a person. Nothing is filled in on its own.
import { useState, useTransition } from "react";
import { readSoilReport } from "@/lib/actions";
import { readSoilText, soilWarnings, PLACEHOLDER_BEARING, type SoilFound } from "@/engineering/soil";
import type { Site, SoilLayer } from "@/model/schema";

type Soil = Site["soil"];
export interface GroundFile { id: string; name: string; kind: string }
const SOURCE: [Soil["bearingSource"], string][] = [["unknown", "I do not know (use the low placeholder)"], ["assumed", "My own assumption"], ["user", "Told to me or typed from a report"], ["tested", "From a ground report that I have checked"]];
const num = (v: string) => { const n = Number(v); return v.trim() !== "" && Number.isFinite(n) && n > 0 ? n : null; };

export function SoilCard({ id, soil, canEdit, files, onChange }: { id: string; soil: Soil; canEdit: boolean; files: GroundFile[]; onChange: (patch: Partial<Soil>) => void }) {
  const [found, setFound] = useState<SoilFound | null>(null), [note, setNote] = useState<{ bad: boolean; text: string } | null>(null), [busy, start] = useTransition();
  const [fileId, setFileId] = useState(files[0]?.id ?? ""), [claude, setClaude] = useState(false), [paste, setPaste] = useState(""), [sure, setSure] = useState(false);
  const warnings = soilWarnings(soil), layers = soil.layers;
  const setLayer = (i: number, patch: Partial<SoilLayer>) => onChange({ layers: layers.map((l, k) => (k === i ? { ...l, ...patch } : l)) });
  const read = () => start(async () => {
    setNote(null); setFound(null);
    const r = await readSoilReport(id, fileId, claude).catch(() => null);
    if (!r) setNote({ bad: true, text: "No connection. Nothing was changed. Please try again." }); else if (r.ok) setFound(r.data); else setNote({ bad: true, text: r.message });
  });
  const readPasted = () => { setNote(null); setFound({ ...readSoilText([paste]), checked: true, hadText: true, usedClaude: false, fileName: "Pasted text" }); };
  const use = () => {
    if (!found) return;
    onChange({ bearing: found.bearing ?? soil.bearing, bearingSource: found.bearing !== null ? "extracted" : soil.bearingSource, foundingDepth: found.foundingDepth ?? soil.foundingDepth, groundwaterDepth: found.groundwaterDepth ?? soil.groundwaterDepth, layers: found.layers.length ? found.layers : soil.layers, evidence: found.evidence.slice(0, 40), reportFileId: fileId || soil.reportFileId, reportNote: `Read from ${found.fileName}${found.usedClaude ? " with Claude" : ""}. Not yet checked by a person.`.slice(0, 400) });
    setFound(null); setSure(false); setNote({ bad: false, text: "The values were added. Check each one against the report, then confirm them below." });
  };
  const grounds = files.filter((f) => f.kind === "ground");
  return <div className="card col"><h2>Ground data</h2>
    <p className="muted">The foundation drawings are sized from the allowable bearing pressure in a ground investigation report. Without one the app uses a low placeholder of {PLACEHOLDER_BEARING} kPa and marks every sheet as assumed. It never makes up soil values.</p>
    <fieldset disabled={!canEdit} className="col wide">
      <div className="grid" style={{ "--min": "210px" } as React.CSSProperties}>
        <label className="field"><span>Allowable bearing pressure (kPa)</span><input type="number" min={10} max={5000} step="1" value={soil.bearing ?? ""} onChange={(e) => { const v = num(e.target.value); onChange({ bearing: v, bearingSource: v === null ? "unknown" : soil.bearingSource === "unknown" ? "user" : soil.bearingSource }); }} /></label>
        <label className="field"><span>How do you know it?</span><select value={soil.bearingSource === "extracted" ? "user" : soil.bearingSource} onChange={(e) => onChange({ bearingSource: e.target.value as Soil["bearingSource"] })}>{SOURCE.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
        <label className="field"><span>Base of footings, below ground (m)</span><input type="number" min={0.3} max={30} step="0.05" value={soil.foundingDepth ?? ""} onChange={(e) => onChange({ foundingDepth: num(e.target.value) })} /></label>
        <label className="field"><span>Water in the ground, depth (m)</span><input type="number" min={0} max={100} step="0.1" value={soil.groundwaterDepth ?? ""} onChange={(e) => onChange({ groundwaterDepth: e.target.value === "" ? null : Number(e.target.value) })} /></label>
      </div>
      {soil.bearingSource === "extracted" && <div className="note warn col tight"><strong>Read from a file. Not yet confirmed.</strong><p>{soil.reportNote}</p>
        <ul className="plain col tight">{soil.evidence.slice(0, 8).map((e, i) => <li key={i} className="small wrap"><strong>{e.field}: {e.value}</strong>{e.page ? ` (page ${e.page})` : ""}{e.verified === false ? " Not found in the report text." : ""} <span className="muted">&ldquo;{e.quote}&rdquo;</span></li>)}</ul>
        <label className="row" style={{ alignItems: "center" }}><input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} /> <span>I checked these numbers against the report.</span></label>
        <div><button type="button" className="btn go" disabled={!sure} onClick={() => { onChange({ bearingSource: "tested", reportNote: "Confirmed by the user against the report." }); setSure(false); }}>Confirm these values</button></div></div>}
      <h3 style={{ fontSize: 16 }}>Layers of ground</h3>
      {layers.length > 0 && <div className="scroll" tabIndex={0} role="region" aria-label="Ground layers"><table><thead><tr><th>From (m)</th><th>To (m)</th><th>What it is</th><th>SPT N</th><th><span className="sr">Remove</span></th></tr></thead><tbody>{layers.map((l, i) => <tr key={i}>
        <td><input type="number" min={0} step="0.1" aria-label={`Layer ${i + 1} from`} value={l.from} onChange={(e) => setLayer(i, { from: Number(e.target.value) })} /></td>
        <td><input type="number" min={0} step="0.1" aria-label={`Layer ${i + 1} to`} value={l.to} onChange={(e) => setLayer(i, { to: Number(e.target.value) })} /></td>
        <td><input aria-label={`Layer ${i + 1} description`} maxLength={200} value={l.description} onChange={(e) => setLayer(i, { description: e.target.value })} /></td>
        <td><input type="number" min={0} max={100} aria-label={`Layer ${i + 1} SPT N value`} value={l.spt ?? ""} onChange={(e) => setLayer(i, { spt: e.target.value === "" ? null : Math.round(Number(e.target.value)) })} /></td>
        <td><button type="button" className="btn quiet danger" aria-label={`Remove layer ${i + 1}`} onClick={() => onChange({ layers: layers.filter((_, k) => k !== i) })}>Remove</button></td></tr>)}</tbody></table></div>}
      <div><button type="button" className="btn" disabled={layers.length >= 30} onClick={() => onChange({ layers: [...layers, { from: layers.at(-1)?.to ?? 0, to: (layers.at(-1)?.to ?? 0) + 1, description: "Clay", spt: null }] })}>Add a layer</button></div>
      {warnings.length > 0 && <div className="note warn col tight" role="status"><strong>Things an engineer would question</strong><ul style={{ paddingLeft: 18 }}>{warnings.map((w) => <li key={w}>{w}</li>)}</ul></div>}
      <h3 style={{ fontSize: 16 }}>Read a ground report</h3>
      <p className="muted small">Upload the report under Documents below as a &ldquo;Ground report&rdquo;. The app reads the text of a PDF on its own server and shows each number with the sentence it came from. You can also paste text copied from the report.</p>
      <div className="row" style={{ alignItems: "end" }}>
        <label className="field" style={{ minWidth: 220, flex: 1 }}><span>Report</span><select value={fileId} onChange={(e) => setFileId(e.target.value)} disabled={!grounds.length}>{grounds.length ? grounds.map((f) => <option key={f.id} value={f.id}>{f.name}</option>) : <option value="">Upload a ground report first</option>}</select></label>
        <button type="button" className="btn" disabled={busy || !fileId || !grounds.length} onClick={read}>{busy ? "Reading…" : "Read the report"}</button></div>
      <label className="row" style={{ alignItems: "center" }}><input type="checkbox" checked={claude} onChange={(e) => setClaude(e.target.checked)} /> <span>Also let Claude read it. The report text goes to Claude. Anything Claude returns must match the report&rsquo;s own words.</span></label>
      <label className="field"><span>Or paste text copied from the report</span><textarea style={{ minHeight: 90 }} value={paste} maxLength={60000} onChange={(e) => setPaste(e.target.value)} placeholder="For example: The allowable bearing capacity is 150 kPa at 1.5 m depth." /></label>
      <div><button type="button" className="btn" disabled={paste.trim().length < 10} onClick={readPasted}>Read the pasted text</button></div>
      <div role="status">{note && <p className={`note ${note.bad ? "bad" : "good"}`}>{note.text}</p>}</div>
      {found && <section className="note col tight" aria-label="What was found"><strong>Found in {found.fileName}{found.usedClaude ? " (with Claude)" : ""}</strong>
        {found.bearing === null && found.foundingDepth === null && found.groundwaterDepth === null && !found.layers.length ? <p>Nothing usable was found.</p> : <ul style={{ paddingLeft: 18 }}>
          {found.bearing !== null && <li>Allowable bearing pressure <strong>{found.bearing} kPa</strong></li>}{found.foundingDepth !== null && <li>Base of footings <strong>{found.foundingDepth} m</strong></li>}{found.groundwaterDepth !== null && <li>Groundwater <strong>{found.groundwaterDepth} m</strong></li>}{found.layers.length > 0 && <li>{found.layers.length} ground layers</li>}</ul>}
        {found.evidence.slice(0, 6).map((e, i) => <p key={i} className="small wrap"><strong>{e.field}</strong>{e.page ? `, page ${e.page}` : ""}{e.verified === false ? ". Not found in the report text." : ""} <span className="muted">&ldquo;{e.quote}&rdquo;</span></p>)}
        {found.notes.map((n) => <p key={n} className="small">{n}</p>)}
        <div className="row"><button type="button" className="btn go" onClick={use} disabled={found.bearing === null && found.foundingDepth === null && found.groundwaterDepth === null && !found.layers.length}>Use these values</button><button type="button" className="btn" onClick={() => setFound(null)}>Discard</button></div></section>}
    </fieldset></div>;
}
