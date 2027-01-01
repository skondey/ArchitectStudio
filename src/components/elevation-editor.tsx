"use client";
// Editing handles on an elevation: doors and windows move and resize, floors
// and the roof change height, and a click on a wall adds a window.
import { useRef, useState } from "react";
import type { Drawing } from "@/drawings/shapes";
import { roofRise } from "@/drawings/drawings";
import { pitchOf } from "@/drawings/look";
import type { Edit } from "@/model/edit";
import { isHorizontal, outsideWall, segmentLength, type Face, type ModelIndex } from "@/model/geometry";
import type { BuildingModel } from "@/model/schema";
import { bareLength, type Units } from "@/model/units";
import type { AskSize, Tool } from "./plan-editor";
import type { Selection } from "./selection";

type P = { x: number; y: number };
type Drag = { from: P; now: P; on: boolean } & ({ k: "move" | "size"; id: string } | { k: "floor"; level: string } | { k: "pitch" });
const r2 = (v: number) => Math.round(v * 100) / 100;

export function ElevationEditor({ m, ix, face, drawing, units, sel, onSelect, commit, tool, step, ask }: { m: BuildingModel; ix: ModelIndex; face: Face; drawing: Drawing; units: Units; sel: Selection; onSelect: (s: Selection) => void; commit: (e: Edit[]) => void; tool: Tool; step: number; ask: (a: AskSize) => void }) {
  const root = useRef<SVGGElement>(null), live = useRef<Drag | null>(null), [drag, setDrag] = useState<Drag | null>(null), put = (d: Drag | null) => { live.current = d; setDrag(d); };
  const levels = m.levels.filter((l) => l.index >= 0).sort((a, b) => a.index - b.index), ground = levels[0], top = levels.at(-1)!, ns = face === "N" || face === "S", span = ns ? ground.width : ground.depth, mirror = face === "N" || face === "E", dir = mirror ? -1 : 1, H = top.elevation + top.height, u = Math.min(0.5, Math.max(0.24, span / 48));
  const snap = (v: number) => Math.round(v / step) * step, chosen = sel?.startsWith("open:") ? sel.slice(5) : null, adding = tool === "door" || tool === "window" ? tool : null;
  const holes = drawing.shapes.flatMap((s) => (s.t === "rect" && s.id && m.openings.some((o) => o.id === s.id) ? [{ id: s.id, x: s.x, y: s.y, w: s.w, h: s.h }] : []));
  const at = (e: { clientX: number; clientY: number }): P => { const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(root.current!.ownerSVGElement!.getScreenCTM()!.inverse()); return { x: p.x, y: p.y }; };
  const start = (e: React.PointerEvent, d: Pick<Drag, "k"> & Record<string, string>) => { if (e.button > 0) return; e.stopPropagation(); e.preventDefault(); try { (e.currentTarget as Element).setPointerCapture(e.pointerId); } catch { /* still works */ } const p = at(e); put({ ...d, from: p, now: p, on: false } as Drag); };
  const move = (e: React.PointerEvent) => { const d = live.current; if (!d) return; const now = at(e); if (!d.on && Math.hypot(now.x - d.from.x, now.y - d.from.y) < u * 0.3) return; put({ ...d, now, on: true }); };
  const host = (id: string) => { const o = m.openings.find((q) => q.id === id)!, wall = outsideWall(ix.rooms.get(o.roomId)!, ix.levels.get(o.levelId)!, face); return { o, len: wall ? segmentLength(wall) : 1 }; };
  const changed = (d: Drag & { id: string }) => { const { o, len } = host(d.id), dx = d.now.x - d.from.x, dy = d.from.y - d.now.y; if (d.k === "size") return { width: r2(Math.min(len - 0.1, Math.max(0.5, snap(o.width + dx * 2)))), height: r2(Math.min(6, Math.max(0.4, snap(o.height + dy)))), at: o.at, sill: o.sill }; const half = o.width / 2 / len; return { width: o.width, height: o.height, at: Math.min(1 - half, Math.max(half, o.at + (snap(dx) * dir) / len)), sill: o.kind === "window" ? r2(Math.min(3, Math.max(0, snap(o.sill + dy)))) : o.sill }; };
  const pitchBy = (d: Drag) => Math.min(1.5, Math.max(0.1, r2(pitchOf(m) + (d.from.y - d.now.y) / (top.depth / 2)))), heightBy = (d: Drag & { level: string }) => r2(Math.min(9, Math.max(2.4, snap(ix.levels.get(d.level)!.height + d.from.y - d.now.y))));
  const drop = () => { const d = live.current; put(null); if (!d) return; if (!d.on) { if (d.k === "move") onSelect(`open:${d.id}`); return; } if (d.k === "pitch") commit([{ type: "setPitch", pitch: pitchBy(d) }]); else if (d.k === "floor") commit([{ type: "setFloorHeight", levelId: d.level, height: heightBy(d) }]); else { const { o } = host(d.id), n = changed(d); onSelect(`open:${d.id}`); commit([{ type: "setOpening", openingId: d.id, at: n.at, ...(d.k === "size" ? { width: n.width, height: n.height } : o.kind === "window" ? { sill: n.sill } : {}) }]); } };
  /** The front-most room whose outside wall is under a point on this side. */
  const wallUnder = (p: P) => { const l = levels.find((q) => -p.y >= q.elevation && -p.y < q.elevation + q.height); if (!l) return null; const v = mirror ? span - p.x : p.x; for (const r of ix.byLevel.get(l.id)!) { const w = outsideWall(r, l, face); if (!w) continue; const a = isHorizontal(w) ? w.x1 : w.y1, len = segmentLength(w); if (v >= a && v <= a + len) return { room: r, level: l, at: (v - a) / len, z: -p.y - l.elevation }; } return null; };
  const click = (e: React.PointerEvent) => { if (e.button > 0) return; const p = at(e), w = wallUnder(p); if (!w) return; if (!adding) { onSelect(`face:${face}:${w.room.id}`); return; } commit([{ type: "addOpening", roomId: w.room.id, other: `out:${face}`, kind: adding, at: w.at, ...(adding === "window" ? { sill: r2(Math.max(0, Math.min(1.2, snap(w.z - 0.7)))) } : {}) }]); };
  const pill = (x: number, y: number, value: number, label: string, run: (v: number) => void, key: string) => { const t = bareLength(value, units), w = t.length * u * 0.62 + u * 0.7; return <g key={key} className="pill" data-size={label} onPointerDown={(e) => e.stopPropagation()} onClick={(e) => ask({ x: e.clientX, y: e.clientY, label, value, run })}><title>{`${label}: click to type`}</title><rect x={x - w / 2} y={y - u * 0.75} width={w} height={u * 1.5} rx={u * 0.25} /><text x={x} y={y + u * 0.36} fontSize={u} textAnchor="middle">{t}</text></g>; };
  const ghost = drag?.on ? drag : null, on = holes.find((h) => h.id === chosen), rise = roofRise(m);

  return <g ref={root} className={`edit${tool ? " tooling" : ""}`} onPointerMove={move} onPointerUp={drop} onPointerCancel={() => put(null)}>
    <rect className="hit" data-edit={`face:${face}`} x={0} y={-H} width={span} height={H} onPointerDown={click} />
    {!adding && holes.map((h) => <rect key={h.id} data-edit={`open:${h.id}`} className="hit item" x={h.x} y={h.y} width={h.w} height={h.h} onPointerDown={(e) => start(e, { k: "move", id: h.id })} />)}
    {levels.map((l) => <g key={l.id}>{pill(-u * 2.4, -(l.elevation + l.height / 2), l.height, `Height of ${l.name}`, (v) => commit([{ type: "setFloorHeight", levelId: l.id, height: v }]), "h")}<rect className="grip ns" x={-u * 0.9} y={-(l.elevation + l.height) - u * 0.25} width={u * 1.4} height={u * 0.5} onPointerDown={(e) => start(e, { k: "floor", level: l.id })}><title>{`Drag to change the height of ${l.name}`}</title></rect></g>)}
    {m.roof !== "flat" && !m.courtyard && <rect className="grip ns" x={span / 2 - u * 0.8} y={-H - rise - u * 0.3} width={u * 1.6} height={u * 0.6} onPointerDown={(e) => start(e, { k: "pitch" })}><title>Drag to change the roof slope</title></rect>}
    {on && !ghost && <g><rect className="mark" x={on.x} y={on.y} width={on.w} height={on.h} strokeWidth={u * 0.14} /><rect className="grip nesw" x={on.x + on.w - u * 0.3} y={on.y - u * 0.3} width={u * 0.6} height={u * 0.6} onPointerDown={(e) => start(e, { k: "size", id: on.id })} />{pill(on.x + on.w / 2, on.y - u * 1.2, host(on.id).o.width, "Opening width", (v) => commit([{ type: "setOpening", openingId: on.id, width: v, at: host(on.id).o.at }]), "w")}{pill(on.x + on.w + u * 1.7, on.y + on.h / 2, on.h, "Opening height", (v) => commit([{ type: "setOpening", openingId: on.id, height: v }]), "oh")}</g>}
    {ghost && <g pointerEvents="none">{ghost.k === "pitch" ? <line className="drop" x1={-0.5} x2={span + 0.5} y1={-H - rise + (ghost.now.y - ghost.from.y)} y2={-H - rise + (ghost.now.y - ghost.from.y)} strokeWidth={u * 0.2} /> : ghost.k === "floor" ? (() => { const l = ix.levels.get(ghost.level)!, h = heightBy(ghost); return <><line className="drop" x1={-0.5} x2={span + 0.5} y1={-(l.elevation + h)} y2={-(l.elevation + h)} strokeWidth={u * 0.2} /><text className="tipmark" x={ghost.now.x + u} y={ghost.now.y - u} fontSize={u * 1.15} strokeWidth={u * 0.3}>{bareLength(h, units)}</text></>; })() : (() => { const n = changed(ghost), { o, len } = host(ghost.id), h = holes.find((q) => q.id === ghost.id); if (!h) return null; const mid = h.x + h.w / 2 + (n.at - o.at) * len * dir, z = ix.levels.get(o.levelId)!.elevation; return <rect className="ghost" x={mid - n.width / 2} y={-(z + n.sill + n.height)} width={n.width} height={n.height} strokeWidth={u * 0.14} />; })()}</g>}
  </g>;
}
