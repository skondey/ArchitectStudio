"use client";
// Step 5: the design studio. Simple mode previews each change before it is
// saved. Architect mode is a full editor: drag, type, add and remove in the
// plan, the elevations and 3D. Both use the same edit commands as the server.
import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { askEdit, saveRevision, type Result } from "@/lib/actions";
import { runChecks } from "@/checks/run";
import { elevation, FACE_NAMES, floorPlan, roofPlan, section, sitePlan } from "@/drawings/drawings";
import { drawingToSvg } from "@/drawings/svg";
import type { Layer } from "@/drawings/shapes";
import { defaultCut } from "@/drawings/section";
import { CATALOG, type ItemKind } from "@/model/catalog";
import { canResize, EditError, roomLength, unreachableRooms, type Edit } from "@/model/edit";
import { itemsOn } from "@/model/furniture";
import { area, hostWall, indexModel, isHorizontal, openingSegment, segmentLength, type Face } from "@/model/geometry";
import { SPACE_CATEGORIES, type Brief, type BuildingModel, type Site } from "@/model/schema";
import { firePlan, structurePlan, ventilationPlan } from "@/drawings/discipline";
import { foundationPlan, soilProfile } from "@/drawings/ground";
import { electricalPlan, plumbingPlan } from "@/drawings/mep";
import { unitsFor } from "@/model/regions";
import { lengthText, parseLength } from "@/model/units";
import { VIEW_IDS, VIEW_NAMES, type ViewId } from "@/drawings/views";
import { AddPanel } from "./add-panel";
import { Coach, MetricsBar } from "./coach-panel";
import { ElevationEditor } from "./elevation-editor";
import { Inspector, Outside } from "./inspector";
import { PlanEditor, type AskSize, type Tool } from "./plan-editor";
import { ITEM_MIME, stillThere, type Selection } from "./selection";
import { StyleBoard } from "./style-board";
import { tryEdits, useDesign, type Note } from "./use-design";
import { useArchitectMode } from "./use-mode";
import { usePlanDrag, WALL_PREFIX } from "./use-plan-drag";
import { DrawingView } from "./ui";
import "./workspace.css";

const View3D = dynamic(() => import("./view3d"), { ssr: false, loading: () => <p className="muted" role="status">Loading 3D…</p> });
type View = ViewId | "styles";
interface Preview { edits: Edit[]; model: BuildingModel; changes: string[]; warnings: string[] }
const FACES4: string[] = ["N", "S", "E", "W"], STEPS = [0.01, 0.05, 0.1, 0.25, 0.5];

export function Studio({ id, version, initial, brief, site, canEdit, undo, redo, demo, briefChanged }: { id: string; version: number; initial: BuildingModel; brief: Brief; site: Site; canEdit: boolean; undo: boolean; redo: boolean; demo: boolean; briefChanged: boolean }) {
  const [note, setNote] = useState<Note | null>(null), d = useDesign(id, { model: initial, version, undo, redo }, setNote), { commit, step } = d, [view, setView] = useState<View>("plan"), [pro, setPro] = useArchitectMode(), [levelId, setLevel] = useState(initial.levels.find((l) => l.index === 0)!.id), [picked, setSel] = useState<Selection>(null);
  const [preview, setPreview] = useState<Preview | null>(null), [ask, setAsk] = useState(""), [zoom, setZoom] = useState(1), [busy, start] = useTransition(), [tool, setTool] = useState<Tool>(null), [snapTo, setSnap] = useState(0.05), [grid, setGrid] = useState(false), [tab, setTab] = useState<"rooms" | "add" | "look">("rooms"), [size, setSize] = useState<AskSize | null>(null), [cut, setCut] = useState<number | null>(null);
  const [assistOpen, setAssistOpen] = useState(false), [narrow, setNarrow] = useState(false), [drawStyle, setDrawStyle] = useState<"graphite" | "rendered">("graphite"), [layersOff, setLayersOff] = useState<Layer[]>([]), [pointer, setPointer] = useState<{ x: number; y: number } | null>(null);
  const m = preview?.model ?? d.model, ix = useMemo(() => indexModel(m), [m]), sel = useMemo(() => stillThere(m, picked), [m, picked]), units = unitsFor(site.country);
  const levels = [...m.levels].sort((a, b) => b.index - a.index), level = ix.levels.get(levelId) ?? levels.find((l) => l.index === 0)!, floorId = useMemo(() => (m.levels.some((l) => l.id === levelId) ? levelId : m.levels.find((l) => l.index === 0)!.id), [m, levelId]), roomId = sel?.startsWith("room:") ? sel.slice(5) : null, room = roomId ? ix.rooms.get(roomId) : undefined;
  const editing = canEdit && !preview && pro && (view === "plan" || view === "3d" || FACES4.includes(view)), autoCut = useMemo(() => defaultCut(m), [m]), cutAt = cut ?? autoCut, setRoom = useCallback((r: string | null) => setSel(r ? `room:${r}` : null), []);
  const drawing = useMemo(() => { switch (view) { case "3d": case "styles": return null; case "plan": return floorPlan(m, floorId, pro ? undefined : roomId ?? undefined, units, drawStyle === "rendered"); case "section": return section(m, units, site, cutAt); case "roof": return roofPlan(m, units); case "site": return sitePlan(m, site); case "foundation": return foundationPlan(m, site); case "soil": return soilProfile(m, site); case "plumbing": return plumbingPlan(m, site, floorId); case "electrical": return electricalPlan(m, site, floorId); case "structure": return structurePlan(m, site, floorId); case "fire": return firePlan(m, site, floorId); case "ventilation": return ventilationPlan(m, site, floorId); default: return elevation(m, view, units); } }, [m, view, floorId, roomId, site, units, pro, cutAt, drawStyle]);
  const unreachable = useMemo(() => unreachableRooms(m), [m]);
  const failed = useMemo(() => runChecks(m, brief, site).checks.filter((c) => c.status === "fail"), [m, brief, site]);

  /** Tries edits on a copy. Later edits build on a preview that is still open. */
  const propose = useCallback((edits: Edit[], fresh = false) => {
    setNote(null);
    try { const all = fresh ? edits : [...(preview?.edits ?? []), ...edits], r = tryEdits(d.model, all); setPreview({ edits: all, ...r }); }
    catch (e) { if (e instanceof EditError) setNote({ bad: true, text: e.message }); else throw e; }
  }, [preview, d.model]);
  /** Architect mode saves each change at once. Simple mode shows a preview first. */
  const change = useCallback((edits: Edit[]) => { if (!canEdit) return; if (!pro || preview) { propose(edits); return; } if (!commit(edits)) return;
    // A new piece, door or window is picked straight away, ready to move or size.
    const e = edits.at(-1)!; if (e.type === "addItem" || e.type === "addOpening") { const n = tryEdits(d.model, edits).model; setSel(e.type === "addItem" ? `item:${n.furniture.at(-1)!.id}` : `open:${n.openings.find((o) => !d.model.openings.some((q) => q.id === o.id))?.id}`); } }, [canEdit, pro, preview, commit, propose, d.model]);
  const dragging = canEdit && !pro && view === "plan" && !busy;
  const [dragShapes, canvasRef, canvasHandlers] = usePlanDrag({ enabled: dragging, m, ix, levelId: level.id, selected: roomId, onSelect: setRoom, propose });
  const shown = useMemo(() => (drawing && view === "plan" && dragShapes.length ? { ...drawing, shapes: [...drawing.shapes, ...dragShapes] } : drawing), [drawing, view, dragShapes]);
  const run = <T,>(fn: () => Promise<Result<T>>, then: (r: T) => void) => start(async () => { setNote(null); const r = await fn().catch(() => null); if (!r) setNote({ bad: true, text: "No connection. Nothing was changed. Please try again." }); else if (r.ok) then(r.data); else setNote({ bad: true, text: r.message }); });
  const apply = () => { if (preview && commit(preview.edits, "Saved. All drawings and schedules now show this change.")) setPreview(null); };
  const request = () => run(() => askEdit(id, ask, level.id, roomId), (r) => { if (r.edits.length) { propose(r.edits, true); setAsk(""); if (narrow) setAssistOpen(false); } if (r.view) setView(r.view); setNote({ bad: !r.edits.length && !r.view && !r.ask, check: !!r.ask, text: r.reply }); });
  const pickTool = (t: Tool) => { setTool(t); if (t && view !== "plan" && !(FACES4.includes(view) && (t === "door" || t === "window")) && !(view === "3d" && typeof t === "object")) setView("plan"); };

  // On narrow screens the assistant is a sheet over the page, so its replies are shown inside it while it is open.
  useEffect(() => { const q = window.matchMedia("(max-width: 1080px)"), f = () => setNarrow(q.matches); f(); q.addEventListener("change", f); return () => q.removeEventListener("change", f); }, []);
  // Keyboard: undo, redo, delete, turn, nudge and escape.
  useEffect(() => {
    if (!pro || !canEdit) return;
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest?.("input, textarea, select, dialog, [contenteditable]")) return; const ctrl = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
      if (ctrl && k === "z") { e.preventDefault(); if (e.shiftKey ? d.redo : d.undo) step(e.shiftKey ? 1 : -1); return; } if (ctrl && k === "y") { e.preventDefault(); if (d.redo) step(1); return; } if (ctrl || e.altKey) return;
      if (e.key === "Escape") { if (tool) setTool(null); else setSel(null); return; } if (!sel || preview) return; const [kind, a, b] = sel.split(":"), item = kind === "item" ? itemsOn(m, ix, level).find((i) => i.id === a) : undefined;
      if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); if (kind === "item") commit([{ type: "removeItem", itemId: a }]); else if (kind === "open") commit([{ type: "removeOpening", openingId: a }]); else if (kind === "room") commit([{ type: "removeRoom", roomId: a }]); return; }
      if (k === "r" && item) { commit([{ type: "setItem", itemId: a, rot: ((item.rot + 90) % 360) as 0 }]); return; }
      const dx = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0, dy = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0; if (!dx && !dy) return; const by = snapTo * (e.shiftKey ? 5 : 1);
      if (item) { e.preventDefault(); commit([{ type: "setItem", itemId: a, x: item.x + dx * by, y: item.y + dy * by }]); }
      else if (kind === "open") { const o = m.openings.find((q) => q.id === a), w = o && hostWall(m, ix, o); if (o && w) { const n = isHorizontal(w) ? dx : dy; if (n) { e.preventDefault(); commit([{ type: "setOpening", openingId: a, at: Math.min(1, Math.max(0, o.at + (n * by) / segmentLength(w))) }]); } } }
      else if (kind === "wall") { e.preventDefault(); commit([{ type: "shiftWall", roomId: a, otherId: b, by: (dx || dy) * by }]); }
    };
    window.addEventListener("keydown", key); return () => window.removeEventListener("keydown", key);
  }, [pro, canEdit, d.undo, d.redo, step, commit, sel, preview, m, ix, level, tool, snapTo]);

  const dropItem = (e: React.DragEvent) => {
    const kind = e.dataTransfer.getData(ITEM_MIME) as ItemKind, svg = (e.currentTarget as HTMLElement).querySelector("svg.drawing") as SVGSVGElement | null, ctm = svg?.getScreenCTM(); if (!(kind in CATALOG) || !ctm) return; e.preventDefault();
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse()), r = ix.byLevel.get(level.id)!.find((q) => p.x >= q.x && p.x <= q.x + q.w && p.y >= q.y && p.y <= q.y + q.d); if (!r) { setNote({ bad: true, text: "Drop furniture inside a room." }); return; } change([{ type: "addItem", roomId: r.id, kind, x: p.x, y: p.y }]);
  };
  /** Pointer position on the drawing, in metres, for the status bar. */
  const track = (e: React.PointerEvent) => { const svg = (e.currentTarget as HTMLElement).querySelector("svg.drawing") as SVGSVGElement | null, ctm = svg?.getScreenCTM(); if (!ctm || view === "3d") { setPointer(null); return; } const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse()); setPointer({ x: p.x, y: p.y }); };
  const downloadSvg = () => { if (!drawing) return; const url = URL.createObjectURL(new Blob([drawingToSvg(drawing)], { type: "image/svg+xml" })), a = document.createElement("a"); a.href = url; a.download = `${view}${view === "plan" || view === "plumbing" || view === "electrical" ? `-${level.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}` : ""}.svg`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); };
  const LAYERS: [Layer, string][] = [["furniture", "Furniture"], ["dimensions", "Dimensions"], ["labels", "Labels"]];
  const planLike = drawing && view !== "3d" && view !== "styles";
  const conceptSheet = ["foundation", "soil", "plumbing", "electrical", "section", "structure"].includes(view);
  const title = (v: ViewId) => (pro ? VIEW_NAMES[v].technical : VIEW_NAMES[v].plain);
  const help = view === "styles" ? "The same plan in five styles. Pick one, then change any finish." : view === "3d" ? (editing ? "Click anything to select it. Drag furniture to move it. Select a door, window or outside wall, then drag it." : "Press Look inside to lift the roof off, then choose a floor on the left.") : editing && view === "plan" ? "Drag rooms, walls, doors, windows and furniture. Click a blue size to type a new one. Arrow keys nudge, R turns, Delete removes, Ctrl+Z undoes." : editing ? "Drag doors and windows, floor lines and the roof top. Click a blue size to type a new one." : dragging ? "Drag a room to move it beside another room. Select a room, then drag a blue handle on its wall to resize it." : "";

  return <div className={`studio${pro ? " pro" : ""}`}>
    <aside className="card col" aria-label="Floors and rooms">
      <label className="field"><span>Floor</span><select value={level.id} onChange={(e) => { setLevel(e.target.value); setSel(null); }}>{levels.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
      {pro && canEdit && <div className="tabs" role="group" aria-label="Panel">{([["rooms", "Rooms"], ["add", "Add"], ["look", "Style"]] as const).map(([k, t]) => <button key={k} type="button" className="btn slim" aria-pressed={tab === k} onClick={() => setTab(k)}>{t}</button>)}</div>}
      {pro && canEdit && tab === "add" ? <AddPanel tool={tool} setTool={pickTool} room={room} level={level} commit={change} /> : pro && canEdit && tab === "look" ? <div className="col"><button type="button" className="btn" onClick={() => setView("styles")}>Compare five styles</button><Outside m={m} commit={change} /></div> : <><h2 style={{ fontSize: 16 }}>Rooms</h2>
        <div className="rooms">{ix.byLevel.get(level.id)!.map((r) => <button key={r.id} aria-pressed={r.id === roomId} onClick={() => { setRoom(r.id); if (view !== "plan" && view !== "3d") setView("plan"); }}><span>{r.name}</span><span className="small">{area(r).toFixed(1)} m²</span></button>)}</div>
        {canEdit && !pro && <AddRoom key={level.id} busy={busy} onAdd={(name, category, size) => propose([{ type: "addRoom", levelId: level.id, name, category, area: size }])} />}</>}
    </aside>
    <main id="main" className="col mid"><h1 className="sr">Refine design</h1>
      <div className="row" style={{ gap: 6 }} role="group" aria-label="Views">{VIEW_IDS.filter((v) => pro || !VIEW_NAMES[v].extra).map((v) => <button key={v} className={`btn${pro ? " slim" : ""}`} style={{ padding: "0 12px" }} aria-pressed={view === v} onClick={() => { setView(v); setNote(null); if (tool && v !== "plan") setTool(null); }}>{title(v)}</button>)}
        <button type="button" className={`btn${pro ? " slim" : ""}`} aria-pressed={view === "styles"} onClick={() => setView("styles")}>Styles</button>
        {!pro && <label className="field" style={{ minWidth: 190 }}><span className="sr">More drawings</span><select value={view !== "styles" && VIEW_NAMES[view].extra ? view : ""} onChange={(e) => e.target.value && setView(e.target.value as View)}><option value="">More drawings</option>{VIEW_IDS.filter((v) => VIEW_NAMES[v].extra).map((v) => <option key={v} value={v}>{VIEW_NAMES[v].plain}</option>)}</select></label>}
        <button type="button" className="btn push" aria-pressed={pro} onClick={() => { setPro(!pro); setTool(null); }} title="Architect mode shows every drawing, size and setting">Architect mode</button></div>
      <div className="row ws-bar">
        {view !== "3d" && levels.length <= 6 && <div className="floors" role="group" aria-label="Floors">{[...levels].reverse().map((l) => <button key={l.id} type="button" className="btn slim" aria-pressed={l.id === level.id} onClick={() => { setLevel(l.id); setSel(null); }}>{l.name}</button>)}{canEdit && <button type="button" className="btn slim" aria-label="Add a floor" title="Add a floor on top" disabled={busy || d.stepping} onClick={() => change([{ type: "addFloor" }])}>+</button>}</div>}
        {view === "plan" && <label className="field inline"><span>Drawing style</span><select value={drawStyle} onChange={(e) => setDrawStyle(e.target.value as "graphite" | "rendered")}><option value="graphite">Graphite</option><option value="rendered">Rendered</option></select></label>}
        {planLike && <details className="pop"><summary className="btn slim">Layers</summary><div className="pop-body" role="group" aria-label="Layers">{LAYERS.map(([k, n]) => <label key={k} className="check"><input type="checkbox" checked={!layersOff.includes(k)} onChange={(e) => setLayersOff(e.target.checked ? layersOff.filter((x) => x !== k) : [...layersOff, k])} />{n}</label>)}<p className="small muted">Switches marks off on screen only. Downloads always include everything.</p></div></details>}
        {planLike && <details className="pop"><summary className="btn slim">Download</summary><div className="pop-body col tight"><button type="button" className="btn slim" onClick={downloadSvg}>This drawing as SVG</button><Link className="btn slim" href={`/p/${id}/export`}>PDF set and other files</Link></div></details>}
      </div>
      <div className="row"><button className="btn" disabled={busy || d.stepping || !d.undo || !canEdit || !!preview} onClick={() => step(-1)}>Undo</button><button className="btn" disabled={busy || d.stepping || !d.redo || !canEdit || !!preview} onClick={() => step(1)}>Redo</button>
        {view !== "3d" && drawing && <><button className="btn" aria-label="Zoom out" disabled={zoom <= 1} onClick={() => setZoom(Math.max(1, zoom / 1.5))}>−</button><button className="btn" aria-label="Zoom in" disabled={zoom > 7} onClick={() => setZoom(zoom * 1.5)}>+</button></>}
        {editing && view !== "3d" && <><label className="row" style={{ gap: 6 }}><span className="small">Snap</span><select className="mini" value={snapTo} onChange={(e) => setSnap(Number(e.target.value))}>{STEPS.map((s) => <option key={s} value={s}>{s.toFixed(2)} m</option>)}</select></label>{view === "plan" && <button type="button" className="btn" aria-pressed={grid} onClick={() => setGrid(!grid)}>Grid</button>}</>}
        {tool && <button type="button" className="btn" onClick={() => setTool(null)}>Stop adding {typeof tool === "object" ? CATALOG[tool.item].name.toLowerCase() : tool}</button>}
        {pro && canEdit && <span className="small muted" role="status">{d.waiting ? "Saving…" : "All changes saved"}</span>}
        <span className="push small">{failed.length ? <Link href={`/p/${id}/engineering`}><span className="chip fail">{failed.length} {failed.length > 1 ? "checks fail" : "check fails"}</span></Link> : <span className="muted">Not reviewed by a professional</span>}</span></div>
      <div role="status">{note && !(narrow && assistOpen) && <p className={`note ${note.bad ? "bad" : note.check ? "warn" : "good"}`}>{note.text}</p>}</div>
      {preview && <section className="note col tight" aria-label="Preview"><strong>Preview. Not saved yet.</strong><ul style={{ paddingLeft: 18 }}>{preview.changes.map((c, i) => <li key={i}>{c}</li>)}</ul>{preview.warnings.map((w) => <p key={w}><strong>Check:</strong> {w}</p>)}<div className="row"><button className="btn go" disabled={busy} onClick={apply}>Apply change</button><button className="btn" disabled={busy} onClick={() => { setPreview(null); setNote(null); }}>Cancel</button></div></section>}
      {briefChanged && <p className="note warn">The brief changed after this design was made. <Link href={`/p/${id}/layouts`}>Compare new layouts</Link></p>}
      {view === "styles" ? <StyleBoard m={m} units={units} canEdit={canEdit && !busy} onPick={(style) => change([{ type: "setStyle", style }])} /> : view === "3d" ? <View3D model={m} site={site} simple={!pro} topIndex={level.index} label={`3D view of the building. Look inside shows ${level.name}. The room list and plans hold the same information.`} selected={sel} onSelect={setSel} onEdit={editing ? change : undefined} />
        : drawing ? <div className="ws-stage" onPointerMove={track} onPointerLeave={() => setPointer(null)}>{pro && canEdit && view === "plan" && <div className="rail" role="toolbar" aria-label="Plan tools" aria-orientation="vertical">{([[null, "Select", "Select and move"], ["door", "Door", "Add a door"], ["window", "Window", "Add a window"], ["passage", "Opening", "Add an open passage"]] as [Tool, string, string][]).map(([t, n, tip]) => <button key={n} type="button" className="btn slim" aria-label={`${n} tool`} title={tip} aria-pressed={tool === t} onClick={() => pickTool(t)}><span aria-hidden="true">{n}</span></button>)}</div>}<div className={`canvas${dragging ? " drag" : ""}`} tabIndex={0} role="region" aria-label={drawing.title} style={{ maxHeight: "72vh" }} ref={canvasRef} {...(dragging ? canvasHandlers : {})} onDragOver={(e) => { if (editing && view === "plan" && e.dataTransfer.types.includes(ITEM_MIME)) e.preventDefault(); }} onDrop={editing && view === "plan" ? dropItem : undefined}><DrawingView d={shown ?? drawing} layersOff={layersOff} onPick={view === "plan" && !editing ? (rid) => { if (!rid.startsWith(WALL_PREFIX)) setRoom(rid); } : undefined} style={{ width: `${zoom * 100}%`, ...(zoom === 1 ? { maxHeight: "70vh" } : {}) }}>{editing && view === "plan" ? <PlanEditor m={m} ix={ix} level={level} units={units} sel={sel} onSelect={setSel} commit={change} tool={tool} step={snapTo} grid={grid} ask={setSize} /> : editing ? <ElevationEditor m={m} ix={ix} face={view as Face} drawing={drawing} units={units} sel={sel} onSelect={setSel} commit={change} tool={tool} step={snapTo} ask={setSize} /> : null}</DrawingView></div></div>
        : <div className="card col"><h2>Add the plot size to see the site</h2><p className="muted">The site sketch uses only sizes you give.</p><div><Link className="btn" href={`/p/${id}/site`}>Go to the site</Link></div></div>}
      {view === "section" && <label className="slide"><span>Cut {lengthText(cutAt, units)} from the left side</span><input type="range" min={0.1} max={level.width - 0.1} step={0.05} value={cutAt} onChange={(e) => setCut(Number(e.target.value))} /></label>}
      <div className="statusbar" aria-label="Status bar"><span>{pointer && planLike ? `X ${pointer.x.toFixed(2)}  Y ${pointer.y.toFixed(2)} m` : "X –  Y –"}</span><span>Snap {editing ? `${snapTo.toFixed(2)} m` : "off"}</span><span>Grid {grid && view === "plan" ? "on" : "off"}</span><span className={unreachable.length ? "bad" : undefined}>{unreachable.length ? `${unreachable.length} ${unreachable.length > 1 ? "rooms" : "room"} not reachable by a door` : "Every room is reachable"}</span><span className="push">Stage: Concept</span></div>
      <p className="small muted">{help} {view !== "3d" && (conceptSheet ? "Concept layout for an engineer to review. Not for construction." : "Concept drawing. Not for construction.")}{(view === "foundation" || view === "soil" || view === "section") && <> <Link href={`/p/${id}/site`}>Add ground data or a soil report</Link></>}</p>
      {pro && <MetricsBar m={m} site={site} units={units} id={id} />}
    </main>
    <aside className="col" aria-label="Details">
      {canEdit && <div className="assist" data-open={assistOpen} onKeyDown={(e) => { if (e.key === "Escape" && assistOpen) setAssistOpen(false); }}><button type="button" className="btn go assist-toggle" aria-expanded={assistOpen} aria-controls="assistant" onClick={() => setAssistOpen(!assistOpen)}>{assistOpen ? "Close assistant" : "Ask the design assistant"}</button><form id="assistant" className="card col tight assist-body" onSubmit={(e) => { e.preventDefault(); request(); }}><div className="row"><h2>Design assistant</h2>{demo && <span className="chip needs_input">Demo mode</span>}</div>{!pro && <div className="row" style={{ gap: 6 }}>{["Add an ensuite to the master bedroom", "Make the kitchen bigger", "Show me the plumbing", "Move the study next to the kitchen"].map((t) => <button key={t} type="button" className="btn quiet" style={{ minHeight: 32 }} onClick={() => setAsk(t)}>{t}</button>)}</div>}{note && narrow && assistOpen && <div role="status"><p className={`note ${note.bad ? "bad" : note.check ? "warn" : "good"}`}>{note.text}</p></div>}<label className="field"><span className="sr">What should change?</span><textarea style={{ minHeight: 76 }} value={ask} maxLength={4000} onChange={(e) => setAsk(e.target.value)} placeholder={pro ? "Make it 14 m wide, Nordic style, with a sofa in the living room" : "Make the kitchen bigger"} /></label><div><button className="btn go" disabled={busy || ask.trim().length < 2}>{busy ? "Working…" : "Preview change"}</button></div><p className="small muted">Want a different starting point? <Link href={`/p/${id}/layouts`}>Compare three designs</Link></p></form></div>}
      {pro ? <><Inspector m={m} ix={ix} level={level} units={units} sel={sel} onSelect={setSel} commit={change} id={id} canEdit={canEdit && !preview} /><Coach m={m} commit={change} onSelect={setSel} canEdit={canEdit && !preview} /></> : <>
        {room ? <RoomPanel key={`${room.id}${roomLength(room)}${room.name}`} pro={pro} m={m} room={room} id={id} canEdit={canEdit && !busy} propose={propose} onRemove={() => { propose([{ type: "removeRoom", roomId: room.id }]); setRoom(null); }} /> : <div className="card"><p className="muted">Pick a room in the drawing or the list to see its details.</p></div>}
        <BuildingPanel key={`${level.id}${level.height}`} pro={pro} m={m} levelId={level.id} canEdit={canEdit && !busy} propose={propose} /></>}
      {canEdit && <RevisionForm busy={busy || !!preview || d.waiting > 0} onSave={(n) => run(() => saveRevision(id, d.version(), n), (r) => setNote({ bad: false, text: `Revision ${r} saved. It will not change when you keep working.` }))} />}
    </aside>
    {size && <SizeBox key={`${size.label}${size.x}`} ask={size} units={units} onClose={() => setSize(null)} />}
  </div>;
}
/** A small box for typing a size, opened where the blue size was clicked. */
function SizeBox({ ask, units, onClose }: { ask: AskSize; units: ReturnType<typeof unitsFor>; onClose: () => void }) {
  const [text, setText] = useState(lengthText(ask.value, units)), v = parseLength(text, units);
  return <form className="size-box" style={{ left: Math.max(8, Math.min(ask.x - 100, window.innerWidth - 228)), top: Math.max(8, Math.min(ask.y + 14, window.innerHeight - 130)) }} onSubmit={(e) => { e.preventDefault(); if (v === null) return; onClose(); if (Math.abs(v - ask.value) > 0.002) ask.run(v); }} onKeyDown={(e) => { if (e.key === "Escape") onClose(); }}><label className="field"><span>{ask.label}</span><input autoFocus value={text} aria-invalid={v === null} onFocus={(e) => e.target.select()} onChange={(e) => setText(e.target.value)} /></label><div className="row" style={{ gap: 6 }}><button className="btn slim go" disabled={v === null}>Set</button><button type="button" className="btn slim" onClick={onClose}>Cancel</button></div></form>;
}

type Propose = (edits: Edit[]) => void;
function RoomPanel({ pro, m, room, id, canEdit, propose, onRemove }: { pro: boolean; m: BuildingModel; room: BuildingModel["rooms"][number]; id: string; canEdit: boolean; propose: Propose; onRemove: () => void }) {
  const ix = indexModel(m), [name, setName] = useState(room.name), [length, setLength] = useState(roomLength(room).toFixed(2)), size = canResize(room, m), canMove = room.role === "room" && room.strip !== "block";
  const near = m.rooms.filter((r) => r.levelId === room.levelId && r.strip === room.strip && r.id !== room.id && canResize(r, m)), doors = m.openings.filter((o) => o.levelId === room.levelId && (o.roomId === room.id || o.other === room.id));
  return <section className="card col" aria-labelledby="room"><div className="col tight"><h2 id="room">{room.name}</h2><p className="muted">{Math.max(room.w, room.d).toFixed(2)} × {Math.min(room.w, room.d).toFixed(2)} m, {area(room).toFixed(1)} m²{room.target ? `. You asked for ${room.target.toFixed(1)} m².` : ""}</p></div>
    <fieldset disabled={!canEdit} className="col">
      <form className="row" style={{ flexWrap: "nowrap", alignItems: "end" }} onSubmit={(e) => { e.preventDefault(); if (name.trim() && name !== room.name) propose([{ type: "renameRoom", roomId: room.id, name }]); }}><label className="field" style={{ flex: 1 }}><span>Name</span><input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} /></label><button className="btn">Rename</button></form>
      {pro && size ? <form className="row" style={{ flexWrap: "nowrap", alignItems: "end" }} onSubmit={(e) => { e.preventDefault(); propose([{ type: "resizeRoom", roomId: room.id, length: Number(length) }]); }}><label className="field" style={{ flex: 1 }}><span>Length along the front (m)</span><input type="number" min={1.2} max={200} step="0.05" required value={length} onChange={(e) => setLength(e.target.value)} /></label><button className="btn">Preview</button></form> : !pro ? <p className="small muted">{room.unit ? "Rooms inside a flat keep their size. Change the flat in the brief." : size ? "Select the room, then drag a blue handle on its wall to make it bigger or smaller." : "This space is sized by the layout."}</p> : <p className="small muted">{room.unit ? "Rooms inside a flat keep their size. Change the flat in the brief." : "This space is sized by the layout."}</p>}
      {canMove && <label className="field"><span>Move next to</span><select value="" onChange={(e) => propose([{ type: "moveRoom", roomId: room.id, nearId: e.target.value, after: true }])}><option value="" disabled>Choose a room</option>{m.rooms.filter((r) => r.levelId === room.levelId && r.role === "room" && r.id !== room.id && r.unit !== room.unit).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>}
      {size && near.length > 0 && <label className="field"><span>Swap places with</span><select value="" onChange={(e) => propose([{ type: "swapRooms", roomId: room.id, otherId: e.target.value }])}><option value="" disabled>Choose a room</option>{near.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>}
      {pro && doors.length > 0 && <details><summary style={{ cursor: "pointer", fontWeight: 600, minHeight: 30 }}>Doors and windows ({doors.length})</summary><ul className="plain col tight" style={{ marginTop: 8 }}>{doors.map((o) => { const g = openingSegment(m, ix, o), w = g ? segmentLength(g).toFixed(2) : o.width.toFixed(2), side = o.other.startsWith("out:") ? FACE_NAMES[o.other.slice(4) as Face] : o.other === "court" ? "Courtyard" : ix.rooms.get(o.other === room.id ? o.roomId : o.other)?.name, what = `${o.kind === "window" ? "Window" : o.kind === "door" ? "Door" : "Opening"}, ${side}`; return <li key={`${o.id}${w}`} className="col tight"><label className="field"><span>{what}: width (m)</span><span className="row" style={{ flexWrap: "nowrap" }}><input type="number" min={0.5} max={12} step="0.05" defaultValue={w} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} onBlur={(e) => { const v = Number(e.target.value); if (v && Math.abs(v - Number(w)) > 0.004) propose([{ type: "setOpening", openingId: o.id, width: v }]); }} /><button type="button" className="btn quiet danger" aria-label={`Remove ${what}`} onClick={() => propose([{ type: "removeOpening", openingId: o.id }])}>Remove</button></span></label></li>; })}</ul></details>}
      <div className="row">{pro && <Link className="btn quiet" href={`/p/${id}/review?object=${room.id}`}>Comment on this room</Link>}{size && <button type="button" className="btn quiet danger" onClick={onRemove}>Remove room</button>}</div>
    </fieldset></section>;
}
function BuildingPanel({ pro, m, levelId, canEdit, propose }: { pro: boolean; m: BuildingModel; levelId: string; canEdit: boolean; propose: Propose }) {
  const level = m.levels.find((l) => l.id === levelId)!, [height, setHeight] = useState(String(level.height)), floors = m.levels.filter((l) => l.index >= 0).length;
  return <section className="card col" aria-labelledby="building"><h2 id="building">Building</h2><fieldset disabled={!canEdit} className="col">
    <label className="field"><span>Roof</span><select value={m.roof} onChange={(e) => propose([{ type: "setRoof", roof: e.target.value as BuildingModel["roof"] }])}><option value="flat">Flat</option><option value="gable">Pitched, two sides</option><option value="hip">Pitched, four sides</option></select></label>
    {pro && <form className="row" style={{ flexWrap: "nowrap", alignItems: "end" }} onSubmit={(e) => { e.preventDefault(); propose([{ type: "setFloorHeight", levelId, height: Number(height) }]); }}><label className="field" style={{ flex: 1 }}><span>{level.name}: height (m)</span><input type="number" min={2.4} max={9} step="0.05" required value={height} onChange={(e) => setHeight(e.target.value)} /></label><button className="btn">Preview</button></form>}
    <div className="row"><button type="button" className="btn" onClick={() => propose([{ type: "addFloor" }])}>Add a floor</button><button type="button" className="btn" disabled={floors < 2} onClick={() => propose([{ type: "removeFloor" }])}>Remove top floor</button></div></fieldset></section>;
}
function AddRoom({ busy, onAdd }: { busy: boolean; onAdd: (name: string, c: (typeof SPACE_CATEGORIES)[number], area: number) => void }) {
  const kinds: [(typeof SPACE_CATEGORIES)[number], string][] = [["sleeping", "Bedroom"], ["wet", "Bathroom"], ["living", "Living room"], ["kitchen", "Kitchen"], ["work", "Study"], ["storage", "Store"], ["teaching", "Classroom"], ["care", "Consulting room"], ["retail", "Shop"], ["flexible", "Other room"]];
  return <details><summary style={{ cursor: "pointer", fontWeight: 600, minHeight: 32 }}>Add a room here</summary><form className="col tight" action={(f) => { const [c, n] = kinds[Number(f.get("kind"))]; onAdd(String(f.get("name")).trim() || n, c, Number(f.get("area"))); }}><label className="field"><span>Kind</span><select name="kind">{kinds.map(([, n], i) => <option key={n} value={i}>{n}</option>)}</select></label><label className="field"><span>Name</span><input name="name" maxLength={60} /></label><label className="field"><span>Size (m²)</span><input name="area" type="number" min={2} max={2000} defaultValue={12} required /></label><button className="btn" disabled={busy}>Preview room</button></form></details>;
}
export function RevisionForm({ busy, onSave }: { busy: boolean; onSave: (note: string) => void }) {
  return <form className="card col tight" action={(f) => onSave(String(f.get("note") ?? ""))}><h2>Save a fixed revision</h2><label className="field"><span>What is it for?</span><input name="note" maxLength={300} placeholder="For the first meeting" /></label><div><button className="btn" disabled={busy}>Save revision</button></div></form>;
}
