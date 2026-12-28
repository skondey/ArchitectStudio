"use client";
// Step 5: the design studio. Every change is previewed from the same model
// code the server uses, and saved only when the user applies it.
import dynamic from "next/dynamic";
import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { applyEdits, askEdit, saveRevision, stepDesign, type Result } from "@/lib/actions";
import { runChecks } from "@/checks/run";
import { elevation, FACE_NAMES, floorPlan, roofPlan, section, sitePlan } from "@/drawings/drawings";
import { applyEdit, canResize, EditError, roomLength, type Edit } from "@/model/edit";
import { area, FACES, indexModel, openingSegment, segmentLength, type Face } from "@/model/geometry";
import { SPACE_CATEGORIES, type Brief, type BuildingModel, type Site } from "@/model/schema";
import { DrawingView } from "./ui";

const View3D = dynamic(() => import("./view3d"), { ssr: false, loading: () => <p className="muted" role="status">Loading 3D…</p> });
type View = "plan" | "3d" | Face | "section" | "roof" | "site";
const VIEWS: [View, string][] = [["plan", "Plan"], ["3d", "3D"], ...FACES.map((f): [View, string] => [f, FACE_NAMES[f]]), ["section", "Section"], ["roof", "Roof"], ["site", "Site"]];
interface Preview { edits: Edit[]; model: BuildingModel; changes: string[]; warnings: string[] }

export function Studio({ id, version, initial, brief, site, canEdit, undo, redo, demo, briefChanged }: { id: string; version: number; initial: BuildingModel; brief: Brief; site: Site; canEdit: boolean; undo: boolean; redo: boolean; demo: boolean; briefChanged: boolean }) {
  const [s, setS] = useState({ model: initial, version, undo, redo }), [view, setView] = useState<View>("plan"), [levelId, setLevel] = useState(initial.levels.find((l) => l.index === 0)!.id), [roomId, setRoom] = useState<string | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null), [note, setNote] = useState<{ bad: boolean; text: string } | null>(null), [ask, setAsk] = useState(""), [zoom, setZoom] = useState(1), [busy, start] = useTransition();
  const m = preview?.model ?? s.model, ix = useMemo(() => indexModel(m), [m]);
  const levels = [...m.levels].sort((a, b) => b.index - a.index), level = ix.levels.get(levelId) ?? levels.find((l) => l.index === 0)!, room = roomId ? ix.rooms.get(roomId) : undefined;
  const drawing = useMemo(() => { const floorId = m.levels.some((l) => l.id === levelId) ? levelId : m.levels.find((l) => l.index === 0)!.id; return view === "3d" ? null : view === "plan" ? floorPlan(m, floorId, roomId ?? undefined) : view === "section" ? section(m) : view === "roof" ? roofPlan(m) : view === "site" ? sitePlan(m, site) : elevation(m, view); }, [m, view, levelId, roomId, site]);
  const failed = useMemo(() => runChecks(m, brief, site).checks.filter((c) => c.status === "fail"), [m, brief, site]);

  /** Tries edits on a copy. Later edits build on a preview that is still open. */
  const propose = (edits: Edit[], fresh = false) => {
    setNote(null);
    try {
      const all = fresh ? edits : [...(preview?.edits ?? []), ...edits]; let model = s.model; const changes: string[] = [], warnings: string[] = [];
      for (const e of all) { const r = applyEdit(model, e); model = r.model; changes.push(...r.changes); warnings.push(...r.warnings); }
      setPreview({ edits: all, model, changes, warnings: [...new Set(warnings)] });
    } catch (e) { if (e instanceof EditError) setNote({ bad: true, text: e.message }); else throw e; }
  };
  const run = <T,>(fn: () => Promise<Result<T>>, then: (d: T) => void) => start(async () => { setNote(null); const r = await fn().catch(() => null); if (!r) setNote({ bad: true, text: "No connection. Nothing was changed. Please try again." }); else if (r.ok) then(r.data); else setNote({ bad: true, text: r.message }); });
  const apply = () => preview && run(() => applyEdits(id, s.version, preview.edits), (d) => { setS({ model: d.model, version: d.version, undo: true, redo: false }); setPreview(null); setNote({ bad: false, text: "Saved. All drawings and schedules now show this change." }); });
  const step = (n: 1 | -1) => run(() => stepDesign(id, s.version, n), (d) => { setS({ model: d.model, version: d.version, undo: d.canUndo, redo: d.canRedo }); setNote({ bad: false, text: n < 0 ? "Undone and saved." : "Redone and saved." }); });
  const request = () => run(() => askEdit(id, ask, level.id), (d) => { if (d.edits.length) { propose(d.edits, true); setAsk(""); } setNote({ bad: !d.edits.length, text: d.reply }); });

  return <div className="studio">
    <aside className="card col" aria-label="Floors and rooms">
      <label className="field"><span>Floor</span><select value={level.id} onChange={(e) => { setLevel(e.target.value); setRoom(null); }}>{levels.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
      <h2 style={{ fontSize: 16 }}>Rooms</h2>
      <div className="rooms">{ix.byLevel.get(level.id)!.map((r) => <button key={r.id} aria-pressed={r.id === roomId} onClick={() => { setRoom(r.id); if (view !== "plan") setView("plan"); }}><span>{r.name}</span><span className="small">{area(r).toFixed(1)} m²</span></button>)}</div>
      {canEdit && <AddRoom key={level.id} busy={busy} onAdd={(name, category, size) => propose([{ type: "addRoom", levelId: level.id, name, category, area: size }])} />}
    </aside>
    <main id="main" className="col mid"><h1 className="sr">Refine design</h1>
      <div className="row" style={{ gap: 6 }} role="group" aria-label="Views">{VIEWS.map(([v, name]) => <button key={v} className="btn" style={{ padding: "0 12px" }} aria-pressed={view === v} onClick={() => setView(v)}>{name}</button>)}</div>
      <div className="row"><button className="btn" disabled={busy || !s.undo || !canEdit || !!preview} onClick={() => step(-1)}>Undo</button><button className="btn" disabled={busy || !s.redo || !canEdit || !!preview} onClick={() => step(1)}>Redo</button>
        {view !== "3d" && drawing && <><button className="btn" aria-label="Zoom out" disabled={zoom <= 1} onClick={() => setZoom(Math.max(1, zoom / 1.5))}>−</button><button className="btn" aria-label="Zoom in" disabled={zoom > 7} onClick={() => setZoom(zoom * 1.5)}>+</button></>}
        <span className="push small">{failed.length ? <Link href={`/p/${id}/engineering`}><span className="chip fail">{failed.length} {failed.length > 1 ? "checks fail" : "check fails"}</span></Link> : <span className="muted">Not reviewed by a professional</span>}</span></div>
      <div role="status">{note && <p className={`note ${note.bad ? "bad" : "good"}`}>{note.text}</p>}</div>
      {preview && <section className="note col tight" aria-label="Preview"><strong>Preview. Not saved yet.</strong><ul style={{ paddingLeft: 18 }}>{preview.changes.map((c, i) => <li key={i}>{c}</li>)}</ul>{preview.warnings.map((w) => <p key={w}><strong>Check:</strong> {w}</p>)}<div className="row"><button className="btn go" disabled={busy} onClick={apply}>{busy ? "Saving…" : "Apply change"}</button><button className="btn" disabled={busy} onClick={() => { setPreview(null); setNote(null); }}>Cancel</button></div></section>}
      {briefChanged && <p className="note warn">The brief changed after this design was made. <Link href={`/p/${id}/layouts`}>Compare new layouts</Link></p>}
      {view === "3d" ? <View3D model={m} topIndex={level.index} label={`3D view up to ${level.name}. The room list and plans hold the same information.`} /> : drawing ? <div className="canvas" tabIndex={0} role="region" aria-label={drawing.title} style={{ maxHeight: "72vh" }}><DrawingView d={drawing} onPick={view === "plan" ? setRoom : undefined} style={{ width: `${zoom * 100}%`, ...(zoom === 1 ? { maxHeight: "70vh" } : {}) }} /></div> : <div className="card col"><h2>Add the plot size to see the site</h2><p className="muted">The site sketch uses only sizes you give.</p><div><Link className="btn" href={`/p/${id}/site`}>Go to the site</Link></div></div>}
      <p className="small muted">{view === "3d" ? "Choose a lower floor on the left to look inside." : "Concept drawing in metres. Not for construction."}</p>
    </main>
    <aside className="col" aria-label="Details">
      {canEdit && <form className="card col tight" onSubmit={(e) => { e.preventDefault(); request(); }}><div className="row"><h2>Ask for a change</h2>{demo && <span className="chip needs_input">Demo mode</span>}</div><label className="field"><span className="sr">What should change?</span><textarea style={{ minHeight: 76 }} value={ask} maxLength={4000} onChange={(e) => setAsk(e.target.value)} placeholder="Make the kitchen bigger" /></label><div><button className="btn go" disabled={busy || ask.trim().length < 2}>{busy ? "Working…" : "Preview change"}</button></div></form>}
      {room ? <RoomPanel key={`${room.id}${roomLength(room)}${room.name}`} m={m} room={room} id={id} canEdit={canEdit && !busy} propose={propose} onRemove={() => { propose([{ type: "removeRoom", roomId: room.id }]); setRoom(null); }} /> : <div className="card"><p className="muted">Pick a room in the drawing or the list to see its details.</p></div>}
      <BuildingPanel key={`${level.id}${level.height}`} m={m} levelId={level.id} canEdit={canEdit && !busy} propose={propose} />
      {canEdit && <RevisionForm busy={busy || !!preview} onSave={(n) => run(() => saveRevision(id, s.version, n), (d) => setNote({ bad: false, text: `Revision ${d} saved. It will not change when you keep working.` }))} />}
    </aside>
  </div>;
}

type Propose = (edits: Edit[]) => void;
function RoomPanel({ m, room, id, canEdit, propose, onRemove }: { m: BuildingModel; room: BuildingModel["rooms"][number]; id: string; canEdit: boolean; propose: Propose; onRemove: () => void }) {
  const ix = indexModel(m), [name, setName] = useState(room.name), [length, setLength] = useState(roomLength(room).toFixed(2)), size = canResize(room);
  const near = m.rooms.filter((r) => r.levelId === room.levelId && r.strip === room.strip && r.id !== room.id && canResize(r)), doors = m.openings.filter((o) => o.levelId === room.levelId && (o.roomId === room.id || o.other === room.id));
  return <section className="card col" aria-labelledby="room"><div className="col tight"><h2 id="room">{room.name}</h2><p className="muted">{Math.max(room.w, room.d).toFixed(2)} × {Math.min(room.w, room.d).toFixed(2)} m, {area(room).toFixed(1)} m²{room.target ? `. You asked for ${room.target.toFixed(1)} m².` : ""}</p></div>
    <fieldset disabled={!canEdit} className="col">
      <form className="row" style={{ flexWrap: "nowrap", alignItems: "end" }} onSubmit={(e) => { e.preventDefault(); if (name.trim() && name !== room.name) propose([{ type: "renameRoom", roomId: room.id, name }]); }}><label className="field" style={{ flex: 1 }}><span>Name</span><input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} /></label><button className="btn">Rename</button></form>
      {size ? <form className="row" style={{ flexWrap: "nowrap", alignItems: "end" }} onSubmit={(e) => { e.preventDefault(); propose([{ type: "resizeRoom", roomId: room.id, length: Number(length) }]); }}><label className="field" style={{ flex: 1 }}><span>Length along the front (m)</span><input type="number" min={1.2} max={200} step="0.05" required value={length} onChange={(e) => setLength(e.target.value)} /></label><button className="btn">Preview</button></form> : <p className="small muted">{room.unit ? "Rooms inside a flat keep their size. Change the flat in the brief." : "This space is sized by the layout."}</p>}
      {size && near.length > 0 && <label className="field"><span>Swap places with</span><select value="" onChange={(e) => propose([{ type: "swapRooms", roomId: room.id, otherId: e.target.value }])}><option value="" disabled>Choose a room</option>{near.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>}
      {doors.length > 0 && <details><summary style={{ cursor: "pointer", fontWeight: 600, minHeight: 30 }}>Doors and windows ({doors.length})</summary><ul className="plain col tight" style={{ marginTop: 8 }}>{doors.map((o) => { const g = openingSegment(m, ix, o), w = g ? segmentLength(g).toFixed(2) : o.width.toFixed(2), side = o.other.startsWith("out:") ? FACE_NAMES[o.other.slice(4) as Face] : o.other === "court" ? "Courtyard" : ix.rooms.get(o.other === room.id ? o.roomId : o.other)?.name, what = `${o.kind === "window" ? "Window" : o.kind === "door" ? "Door" : "Opening"}, ${side}`; return <li key={`${o.id}${w}`} className="col tight"><label className="field"><span>{what}: width (m)</span><span className="row" style={{ flexWrap: "nowrap" }}><input type="number" min={0.5} max={12} step="0.05" defaultValue={w} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} onBlur={(e) => { const v = Number(e.target.value); if (v && Math.abs(v - Number(w)) > 0.004) propose([{ type: "setOpening", openingId: o.id, width: v }]); }} /><button type="button" className="btn quiet danger" aria-label={`Remove ${what}`} onClick={() => propose([{ type: "removeOpening", openingId: o.id }])}>Remove</button></span></label></li>; })}</ul></details>}
      <div className="row"><Link className="btn quiet" href={`/p/${id}/review?object=${room.id}`}>Comment on this room</Link>{size && <button type="button" className="btn quiet danger" onClick={onRemove}>Remove room</button>}</div>
    </fieldset></section>;
}
function BuildingPanel({ m, levelId, canEdit, propose }: { m: BuildingModel; levelId: string; canEdit: boolean; propose: Propose }) {
  const level = m.levels.find((l) => l.id === levelId)!, [height, setHeight] = useState(String(level.height)), floors = m.levels.filter((l) => l.index >= 0).length;
  return <section className="card col" aria-labelledby="building"><h2 id="building">Building</h2><fieldset disabled={!canEdit} className="col">
    <label className="field"><span>Roof</span><select value={m.roof} onChange={(e) => propose([{ type: "setRoof", roof: e.target.value as BuildingModel["roof"] }])}><option value="flat">Flat</option><option value="gable">Pitched, two sides</option><option value="hip">Pitched, four sides</option></select></label>
    <form className="row" style={{ flexWrap: "nowrap", alignItems: "end" }} onSubmit={(e) => { e.preventDefault(); propose([{ type: "setFloorHeight", levelId, height: Number(height) }]); }}><label className="field" style={{ flex: 1 }}><span>{level.name}: height (m)</span><input type="number" min={2.4} max={9} step="0.05" required value={height} onChange={(e) => setHeight(e.target.value)} /></label><button className="btn">Preview</button></form>
    <div className="row"><button type="button" className="btn" onClick={() => propose([{ type: "addFloor" }])}>Add a floor</button><button type="button" className="btn" disabled={floors < 2} onClick={() => propose([{ type: "removeFloor" }])}>Remove top floor</button></div></fieldset></section>;
}
function AddRoom({ busy, onAdd }: { busy: boolean; onAdd: (name: string, c: (typeof SPACE_CATEGORIES)[number], area: number) => void }) {
  const kinds: [(typeof SPACE_CATEGORIES)[number], string][] = [["sleeping", "Bedroom"], ["wet", "Bathroom"], ["living", "Living room"], ["kitchen", "Kitchen"], ["work", "Study"], ["storage", "Store"], ["teaching", "Classroom"], ["care", "Consulting room"], ["retail", "Shop"], ["flexible", "Other room"]];
  return <details><summary style={{ cursor: "pointer", fontWeight: 600, minHeight: 32 }}>Add a room here</summary><form className="col tight" action={(f) => { const [c, n] = kinds[Number(f.get("kind"))]; onAdd(String(f.get("name")).trim() || n, c, Number(f.get("area"))); }}><label className="field"><span>Kind</span><select name="kind">{kinds.map(([, n], i) => <option key={n} value={i}>{n}</option>)}</select></label><label className="field"><span>Name</span><input name="name" maxLength={60} /></label><label className="field"><span>Size (m²)</span><input name="area" type="number" min={2} max={2000} defaultValue={12} required /></label><button className="btn" disabled={busy}>Preview room</button></form></details>;
}
export function RevisionForm({ busy, onSave }: { busy: boolean; onSave: (note: string) => void }) {
  return <form className="card col tight" action={(f) => onSave(String(f.get("note") ?? ""))}><h2>Save a fixed revision</h2><label className="field"><span>What is it for?</span><input name="note" maxLength={300} placeholder="For the first meeting" /></label><div><button className="btn" disabled={busy}>Save revision</button></div></form>;
}
