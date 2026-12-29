"use client";
// Step 1: pick a starting point. The pictures are drawn by the app itself.
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { changeBuilding, createProject } from "@/lib/actions";
import { COUNTRIES } from "@/model/regions";
import { LIMITS, type Brief } from "@/model/schema";

export interface Choice { type: Brief["buildingType"]; name: string; about: string; picture: React.ReactNode }
export function BuildingPicker({ choices, project }: { choices: Choice[]; project?: { id: string; version: number; type: Brief["buildingType"]; storeys: number; canEdit: boolean } }) {
  const router = useRouter(), [type, setType] = useState(project?.type ?? "house"), [storeys, setStoreys] = useState(String(project?.storeys ?? 2)), [error, setError] = useState(""), [country, setCountry] = useState(""), [busy, start] = useTransition();
  const go = (blank: boolean) => start(async () => {
    setError("");
    const n = Number(storeys);
    const r = project ? await changeBuilding(project.id, project.version, type, n) : await createProject(type, blank ? 1 : n, blank, country);
    if (r && !r.ok) setError(r.message); else if (project) router.push(`/p/${project.id}/describe`);
  });
  return <form className="col wide" onSubmit={(e) => { e.preventDefault(); go(false); }}>
    {!project && <div className="card row"><div className="col tight" style={{ flex: "1 1 320px" }}><h2>Describe your own building</h2><p className="muted">Any mix of rooms, up to {LIMITS.storeys} storeys and {LIMITS.basements} basements. Write it in your own words.</p></div><button type="button" className="btn go" disabled={busy} onClick={() => go(true)}>Describe it</button></div>}
    <fieldset disabled={busy || (project && !project.canEdit)} className="col"><legend><h2>{project ? "Building type" : "Or start from a building type"}</h2></legend>
      <div className="grid" style={{ "--min": "230px", marginTop: 12 } as React.CSSProperties}>{choices.map((c) => <label key={c.type} className="card pick"><input type="radio" name="type" value={c.type} checked={type === c.type} onChange={() => setType(c.type)} /><span className="thumb">{c.picture}</span><strong>{c.name}</strong><span className="small muted">{c.about}</span></label>)}</div>
    </fieldset>
    <div className="row" style={{ alignItems: "end" }}>{!project && <label className="field" style={{ width: 240 }}><span>Where will it be built?</span><select value={country} onChange={(e) => setCountry(e.target.value)}><option value="">Not decided yet</option>{COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}</select></label>}<label className="field" style={{ width: 190 }}><span>Storeys above ground</span><input type="number" min={1} max={LIMITS.storeys} required value={storeys} onChange={(e) => setStoreys(e.target.value)} /></label><button className="btn go" disabled={busy || (project && !project.canEdit)}>{busy ? "Setting up…" : project ? "Replace the brief" : "Start with this"}</button></div>
    {project && <p className="muted">This replaces your room list with a new starting list. A design you already made stays until you choose a new layout.</p>}
    <div role="status">{error && <p className="note bad">{error}</p>}</div>
  </form>;
}
