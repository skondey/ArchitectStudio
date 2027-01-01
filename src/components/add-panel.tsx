"use client";
// Things to put in the design: doors, windows, rooms and furniture. Furniture
// can be dragged onto the plan or the 3D view, or picked and then placed.
import { useMemo, useState } from "react";
import { CATALOG, ITEM_KINDS, COLORS, type ItemKind } from "@/model/catalog";
import type { Edit } from "@/model/edit";
import { parts } from "@/model/furniture";
import { SPACE_CATEGORIES, type Level, type Room } from "@/model/schema";
import type { Tool } from "./plan-editor";
import { ITEM_MIME } from "./selection";

const ROOMS: [(typeof SPACE_CATEGORIES)[number], string, number][] = [["sleeping", "Bedroom", 14], ["wet", "Bathroom", 5], ["living", "Living room", 22], ["kitchen", "Kitchen", 14], ["work", "Study", 10], ["storage", "Store", 5], ["teaching", "Classroom", 50], ["care", "Consulting room", 14], ["retail", "Shop", 30], ["flexible", "Other room", 12]];
const INSIDE: [string, number][] = [["Ensuite", 4], ["Walk-in wardrobe", 4], ["Half bathroom", 2.5], ["Pantry", 3]];
const groups = [...new Set(ITEM_KINDS.map((k) => CATALOG[k].group))];
function Icon({ kind }: { kind: ItemKind }) {
  const c = CATALOG[kind], list = useMemo(() => parts({ id: "x", roomId: "x", kind, x: 0, y: 0, w: c.w, d: c.d, h: c.h, rot: 0, color: c.color }), [kind, c]), s = Math.max(c.w, c.d) * 1.12;
  return <svg aria-hidden="true" viewBox={`${-s / 2} ${-s / 2} ${s} ${s}`} width="46" height="46">{[...list].sort((a, b) => a.z + a.h - b.z - b.h).map((p, i) => <rect key={i} x={p.x} y={p.y} width={p.w} height={p.d} rx={p.shape && p.shape !== "box" ? Math.min(p.w, p.d) / 2 : s * 0.012} fill={p.color ?? (p.kind === "leaf" ? "#6f8f4e" : p.kind === "dark" ? "#3a3d40" : p.kind === "wood" ? COLORS.oak : p.kind === "metal" || p.kind === "mirror" ? "#b9bdc0" : "#e9e4da")} stroke="#4a4f4d" strokeWidth={s * 0.012} />)}</svg>;
}
export function AddPanel({ tool, setTool, room, level, commit }: { tool: Tool; setTool: (t: Tool) => void; room?: Room; level: Level; commit: (e: Edit[]) => void }) {
  const [group, setGroup] = useState(groups[0]), item = tool && typeof tool === "object" ? tool.item : null, pick = (t: Tool) => setTool(JSON.stringify(t) === JSON.stringify(tool) ? null : t);
  return <div className="col"><div className="col tight"><h3>Doors and windows</h3><div className="row" style={{ gap: 6 }}>{([["window", "Window"], ["door", "Door"], ["passage", "Open passage"]] as const).map(([k, t]) => <button key={k} type="button" className="btn slim" aria-pressed={tool === k} onClick={() => pick(k)}>{t}</button>)}</div><p className="small muted">Pick one, then click a wall. Press Esc to stop.</p></div>
    <div className="col tight"><h3>Furniture</h3><label className="field"><span className="sr">Kind of furniture</span><select value={group} onChange={(e) => setGroup(e.target.value)}>{groups.map((g) => <option key={g}>{g}</option>)}</select></label>
      <div className="tiles">{ITEM_KINDS.filter((k) => CATALOG[k].group === group).map((k) => <button key={k} type="button" className="tile" aria-pressed={item === k} draggable onDragStart={(e) => { e.dataTransfer.setData(ITEM_MIME, k); e.dataTransfer.effectAllowed = "copy"; }} onClick={() => pick({ item: k })}><Icon kind={k} /><span>{CATALOG[k].name}</span></button>)}</div>
      <p className="small muted">Drag a piece onto the plan or the 3D view, or click it and then click the plan.</p>{item && room && <div><button type="button" className="btn slim" onClick={() => { commit([{ type: "addItem", roomId: room.id, kind: item }]); setTool(null); }}>Find a place in {room.name}</button></div>}</div>
    <div className="col tight"><h3>Rooms on {level.name.toLowerCase()}</h3><div className="row" style={{ gap: 6 }}>{ROOMS.map(([category, name, area]) => <button key={name} type="button" className="btn slim" onClick={() => commit([{ type: "addRoom", levelId: level.id, name, category, area }])}>{name}</button>)}</div>
      {room && room.role === "room" && <><h3>Inside {room.name}</h3><div className="row" style={{ gap: 6 }}>{INSIDE.map(([name, area]) => <button key={name} type="button" className="btn slim" onClick={() => commit([{ type: "addRoomInside", hostId: room.id, name, category: name.includes("ath") || name === "Ensuite" ? "wet" : "storage", area }])}>{name}</button>)}</div></>}</div>
  </div>;
}
