"use client";
// Step 3: what is known about the site, and how it is known.
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { registerFile, removeFile, saveSite, type Result } from "@/lib/actions";
import { browserDb } from "@/lib/supabase/browser";
import { SITE_FACTS, SOURCES, type Site } from "@/model/schema";
import { COUNTRIES, countryName, unitsFor } from "@/model/regions";
import { unitName } from "@/model/units";
import { SoilCard } from "./soil-card";
import { SAVE_TEXT, useSaver } from "./use-saver";

const SOURCE: Record<Site["plotSource"], string> = { unknown: "Not known", user: "I measured or was told", assumed: "A guess", extracted: "Copied from a document", surveyed: "From a survey", tested: "From a test report" };
const FACTS: Record<(typeof SITE_FACTS)[number], [string, string]> = { groundInvestigation: ["Ground investigation report", "Who made it, and what it says"], groundwater: ["Water in the ground", "Depth, and the season it was measured"], levels: ["Ground levels and slope", "Highest and lowest points"], setbacks: ["Distance required from boundaries", "As told by the local authority"], easements: ["Rights of way or shared strips", ""], utilities: ["Water, power and sewer connections", "Where they reach the plot"], drainage: ["Where rainwater goes", ""], hazards: ["Flooding or other dangers", ""] };
const KINDS = { survey: "Survey", ground: "Ground report", drawing: "Drawing", photo: "Photo", other: "Other" };
export interface SiteFile { id: string; name: string; kind: string; size: number; url: string | null }

export function SiteEditor({ id, version, initial, canEdit, files }: { id: string; version: number; initial: Site; canEdit: boolean; files: SiteFile[] }) {
  const router = useRouter(), [site, setSite] = useState(initial), saver = useSaver<Site>(version, (v, s) => saveSite(id, v, s)), [busy, start] = useTransition(), [note, setNote] = useState<{ bad: boolean; text: string } | null>(null), [kind, setKind] = useState("survey");
  const edit = (patch: Partial<Site>) => { const s = { ...site, ...patch }; setSite(s); saver.queue(s); };
  const fact = (k: (typeof SITE_FACTS)[number], patch: Partial<Site["facts"][typeof k]>) => edit({ facts: { ...site.facts, [k]: { ...site.facts[k], ...patch } } });
  const size = (v: string) => { const n = Number(v); return v && n > 0 && n <= 5000 ? n : null; };
  const upload = (file: File | undefined) => { if (!file) return; start(async () => {
    setNote(null);
    const ext = { "application/pdf": "pdf", "image/png": "png", "image/jpeg": "jpg" }[file.type];
    if (!ext) return setNote({ bad: true, text: "Use a PDF, PNG or JPG file." });
    if (file.size > 25 * 1024 * 1024) return setNote({ bad: true, text: "That file is larger than 25 MB." });
    const path = `${id}/${crypto.randomUUID()}.${ext}`, up = await browserDb().storage.from("project-files").upload(path, file, { contentType: file.type });
    if (up.error) return setNote({ bad: true, text: "The upload failed. Please try again." });
    const r = await registerFile(id, { path, name: file.name.slice(0, 200), kind });
    setNote(r.ok ? { bad: false, text: `${file.name} was added.` } : { bad: true, text: r.message });
  }); };
  const act = (fn: () => Promise<Result>) => start(async () => { const r = await fn(); setNote(r.ok ? null : { bad: true, text: r.message }); });
  return <div className="col wide">
    <div className="row"><span role="status" className="small muted">{SAVE_TEXT[saver.state]}</span></div>{saver.message && <p className="note bad" role="alert">{saver.message}</p>}
    <fieldset disabled={!canEdit} className="col wide">
      <div className="card col"><h2>Place</h2><div className="grid" style={{ "--min": "210px" } as React.CSSProperties}>
        <label className="field"><span>Country</span><select value={site.country} onChange={(e) => edit({ country: e.target.value })}><option value="">Choose</option>{COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}</select></label>
        <label className="field"><span>{site.country === "US" ? "State" : "Region or state"}</span><input value={site.region} maxLength={80} onChange={(e) => edit({ region: e.target.value })} /></label>
        <label className="field"><span>{site.country === "GH" ? "Town and assembly" : "City or town"}</span><input value={site.locality} maxLength={80} onChange={(e) => edit({ locality: e.target.value })} /></label></div>
        {site.country && site.country !== "GH" && site.country !== "US" && <p className="note warn">Building rules for {countryName(site.country)} are not in the app, so no local rule is checked. Ask the local building authority for the code and permit rules. Drawings use {unitName(unitsFor(site.country)).toLowerCase()}.</p>}</div>
      <div className="card col"><h2>Plot and ground</h2><div className="grid" style={{ "--min": "210px" } as React.CSSProperties}>
        <label className="field"><span>Plot width, along the street (m)</span><input type="number" min={1} max={5000} step="0.1" defaultValue={site.plotWidth ?? ""} onChange={(e) => edit({ plotWidth: size(e.target.value) })} /></label>
        <label className="field"><span>Plot depth (m)</span><input type="number" min={1} max={5000} step="0.1" defaultValue={site.plotDepth ?? ""} onChange={(e) => edit({ plotDepth: size(e.target.value) })} /></label>
        <label className="field"><span>How do you know the size?</span><select value={site.plotSource} onChange={(e) => edit({ plotSource: e.target.value as Site["plotSource"] })}>{SOURCES.filter((s) => s !== "tested").map((s) => <option key={s} value={s}>{SOURCE[s]}</option>)}</select></label>
        <label className="field"><span>What the ground looks like</span><select value={site.ground} onChange={(e) => edit({ ground: e.target.value as Site["ground"] })}><option value="unknown">I do not know</option><option value="clay">Clay</option><option value="sand">Sand</option><option value="rock">Rock</option><option value="fill">Filled or made ground</option><option value="sloping">Sloping land</option></select></label></div>
        <p className="muted">Not knowing the ground is fine for now. How it looks never replaces a ground investigation.</p></div>
      <SoilCard id={id} soil={site.soil} canEdit={canEdit} files={files} onChange={(patch) => edit({ soil: { ...site.soil, ...patch } })} />
      <details className="card" open={SITE_FACTS.some((k) => site.facts[k]?.value)}><summary style={{ minHeight: 32, cursor: "pointer", fontWeight: 700 }}>Other facts, if you have them</summary><div className="col" style={{ marginTop: 14 }}>{SITE_FACTS.map((k) => <div key={k} className="grid" style={{ "--min": "200px", alignItems: "end" } as React.CSSProperties}>
        <label className="field"><span>{FACTS[k][0]}</span><input placeholder={FACTS[k][1]} maxLength={300} value={site.facts[k]?.value ?? ""} onChange={(e) => fact(k, { value: e.target.value })} /></label>
        <label className="field"><span>How it is known<span className="sr">: {FACTS[k][0]}</span></span><select value={site.facts[k]?.source ?? "unknown"} onChange={(e) => fact(k, { source: e.target.value as Site["plotSource"] })}>{SOURCES.map((s) => <option key={s} value={s}>{SOURCE[s]}</option>)}</select></label>
        <label className="field"><span>Date<span className="sr">: {FACTS[k][0]}</span></span><input type="date" value={site.facts[k]?.date ?? ""} onChange={(e) => fact(k, { date: e.target.value })} /></label></div>)}</div></details>
      <div className="card col"><h2>Documents</h2><p className="muted">Surveys, ground reports and photos. PDF, PNG or JPG, up to 25 MB. They are stored for your team. Only a ground report is read, and only when you press Read the report above.</p>
        <div className="row" style={{ alignItems: "end" }}><label className="field" style={{ width: 180 }}><span>Type</span><select value={kind} onChange={(e) => setKind(e.target.value)}>{Object.entries(KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label><label className="field"><span>Add a file</span><input type="file" accept="application/pdf,image/png,image/jpeg" disabled={busy} onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ""; }} /></label></div>
        <div role="status">{busy && <p className="muted">Working…</p>}{note && <p className={`note ${note.bad ? "bad" : "good"} wrap`}>{note.text}</p>}</div>
        {files.length > 0 && <ul className="plain">{files.map((f) => <li key={f.id} className="row"><span className="chip not_checked">{KINDS[f.kind as keyof typeof KINDS]}</span>{f.url ? <a className="wrap" href={f.url} target="_blank" rel="noreferrer">{f.name}</a> : <span className="wrap">{f.name}</span>}<span className="small muted">{(f.size / 1048576).toFixed(1)} MB</span><button type="button" className="btn quiet danger" disabled={busy} aria-label={`Delete ${f.name}`} onClick={() => { if (window.confirm(`Delete ${f.name}?`)) act(() => removeFile(id, f.id)); }}>Delete</button></li>)}</ul>}</div>
    </fieldset>
    <div><button className="btn go" onClick={async () => { if (await saver.flush()) router.push(`/p/${id}/layouts`); }}>Continue to layouts</button></div>
  </div>;
}
