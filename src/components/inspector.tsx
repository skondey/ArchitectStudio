"use client";
// The panel on the right of Architect mode. It shows the settings of whatever
// is selected. Every field takes typed sizes and makes one edit command.
import Link from "next/link";
import { useId, useState } from "react";
import { grain } from "@/drawings/hatch";
import { pitchOf, roomLook } from "@/drawings/look";
import { CATALOG, COLORS, COLOR_IDS, DOOR_STYLES, FLOOR_FINISHES, OPENING_STYLES, OUTSIDE_PARTS, PART_FINISHES, STYLES, WALL_FINISHES, WINDOW_STYLES, type ColorId, type Finish, type OutsidePart } from "@/model/catalog";
import { canRecess, canResize, recessSide, type Edit } from "@/model/edit";
import { itemsOn } from "@/model/furniture";
import { area, cell, hostWall, openingSegment, outsideWall, segmentLength, sharedWall, type Face, type ModelIndex } from "@/model/geometry";
import { SPACE_CATEGORIES, type BuildingModel, type Level, type Room } from "@/model/schema";
import { areaText, lengthText, parseLength, type Units } from "@/model/units";
import type { Selection } from "./selection";
import { DrawingView } from "./ui";

type Commit = (e: Edit[]) => void;
export const FACE_PLAIN: Record<Face, string> = { S: "Front", N: "Back", W: "Left side", E: "Right side" };
/** A size you can type in metres, millimetres or feet and inches. */
export function Size({ label, value, units, onSet, signed = false }: { label: string; value: number; units: Units; onSet: (v: number) => void; signed?: boolean }) {
  const shown = lengthText(value, units), [text, setText] = useState(shown), [last, setLast] = useState(shown), [bad, setBad] = useState(false), id = useId();
  if (last !== shown) { setLast(shown); setText(shown); }
  const done = () => { if (text === shown) return; const minus = signed && /^\s*-/.test(text), v = parseLength(text.replace(/^\s*-/, ""), units); if (v === null) { setBad(true); return; } setBad(false); const next = minus ? -v : v; if (Math.abs(next - value) > 0.004) onSet(Math.round(next * 1000) / 1000); setText(shown); };
  return <div className="field"><label htmlFor={id}>{label}</label><input id={id} value={text} inputMode="text" aria-invalid={bad} onChange={(e) => { setText(e.target.value); setBad(false); }} onBlur={done} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); done(); } if (e.key === "Escape") { setText(shown); setBad(false); } }} />{bad && <span className="small bad-text">Type a size, such as {units === "imperial" ? "12'6\"" : "3.60"}.</span>}</div>;
}
export function Swatches({ label, list, value, onPick }: { label: string; list: Record<string, Finish>; value: string | null; onPick: (id: string) => void }) {
  return <fieldset className="col tight"><legend>{label}{value && list[value] ? `: ${list[value].name}` : ""}</legend><div className="swatches">{Object.entries(list).map(([id, f]) => <button key={id} type="button" className="swatch" title={f.name} aria-label={f.name} aria-pressed={id === value} style={{ background: f.color }} onClick={() => onPick(id)}><DrawingView hidden d={{ title: f.name, alt: "", x: 0, y: 0, w: 1.6, h: 1.6, shapes: grain({ x: 0, y: 0, w: 1.6, h: 1.6 }, f, 1.4) }} /></button>)}</div></fieldset>;
}
const Actions = ({ children }: { children: React.ReactNode }) => <div className="row" style={{ gap: 6 }}>{children}</div>;
const B = ({ children, go, danger, pressed }: { children: React.ReactNode; go: () => void; danger?: boolean; pressed?: boolean }) => <button type="button" className={`btn slim${danger ? " danger" : ""}`} aria-pressed={pressed} onClick={go}>{children}</button>;

export function Inspector({ m, ix, level, units, sel, onSelect, commit, id, canEdit }: { m: BuildingModel; ix: ModelIndex; level: Level; units: Units; sel: Selection; onSelect: (s: Selection) => void; commit: Commit; id: string; canEdit: boolean }) {
  const [kind, a, b] = sel?.split(":") ?? [], p = { m, ix, level, units, onSelect, commit, id };
  const body = kind === "room" && ix.rooms.get(a) ? <RoomBox key={a} {...p} room={ix.rooms.get(a)!} /> : kind === "item" ? <ItemBox {...p} itemId={a} /> : kind === "open" ? <OpeningBox {...p} openingId={a} /> : kind === "wall" ? <WallBox {...p} a={ix.rooms.get(a)!} b={ix.rooms.get(b)!} /> : kind === "face" ? <FaceBox {...p} face={a as Face} room={b ? ix.rooms.get(b) : undefined} /> : <BuildingBox {...p} />;
  return <fieldset disabled={!canEdit} className="card col inspector">{kind && <div><button type="button" className="btn slim quiet" onClick={() => onSelect(null)}>← Whole building</button></div>}{body}</fieldset>;
}
type Part = { m: BuildingModel; ix: ModelIndex; level: Level; units: Units; onSelect: (s: Selection) => void; commit: Commit; id: string };

function RoomBox({ m, ix, level, units, onSelect, commit, id, room }: Part & { room: Room }) {
  const [name, setName] = useState(room.name), [scope, setScope] = useState<"room" | "floor" | "building">("room"), look = roomLook(m, room), stiff = room.role === "stair" || room.role === "lift", ours = m.openings.filter((o) => o.levelId === room.levelId && (o.roomId === room.id || o.other === room.id)), others = ix.byLevel.get(room.levelId)!.filter((r) => r.role === "room" && r.id !== room.id && r.unit === room.unit);
  const set = (surface: "floor" | "wall") => (finish: string) => commit([{ type: "setFinish", roomId: room.id, surface, finish: finish as "oak", scope }]);
  return <><div className="col tight"><h2>{room.name}</h2><p className="muted">{areaText(area(room), units)}{room.target ? `. You asked for ${areaText(room.target, units)}.` : ""}</p></div>
    <div className="two"><Size label="Width" value={room.w} units={units} onSet={(w) => commit([{ type: "setRoomSize", roomId: room.id, w }])} /><Size label="Depth" value={room.d} units={units} onSet={(d) => commit([{ type: "setRoomSize", roomId: room.id, d }])} /></div>
    <label className="field"><span>Name</span><input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} onBlur={() => { if (name.trim() && name !== room.name) commit([{ type: "renameRoom", roomId: room.id, name }]); }} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} /></label>
    {room.role === "room" && <label className="field"><span>Used for</span><select value={room.category} onChange={(e) => commit([{ type: "setRoomUse", roomId: room.id, category: e.target.value as Room["category"] }])}>{SPACE_CATEGORIES.map((c) => <option key={c} value={c}>{c[0].toUpperCase() + c.slice(1)}</option>)}</select></label>}
    {room.role === "room" && room.strip !== "block" && others.length > 0 && <label className="field"><span>Move next to</span><select value="" onChange={(e) => commit([{ type: "moveRoom", roomId: room.id, nearId: e.target.value, after: true }])}><option value="" disabled>Choose a room</option>{others.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>}
    {canRecess(m, room) && <div className="col tight"><Size label={`Step the ${recessSide(room) === "S" ? "front" : "back"} wall in by`} value={room.setback} units={units} onSet={(depth) => commit([{ type: "setRecess", roomId: room.id, depth, open: room.open }])} />{room.setback > 0 && <Actions><B pressed={!room.open} go={() => commit([{ type: "setRecess", roomId: room.id, depth: room.setback, open: false }])}>{level.index > 0 ? "Balcony" : "Covered porch"}</B><B pressed={room.open} go={() => commit([{ type: "setRecess", roomId: room.id, depth: room.setback, open: true }])}>Open to the sky</B></Actions>}</div>}
    {!stiff && <><Actions>{(["room", "floor", "building"] as const).map((s) => <B key={s} pressed={scope === s} go={() => setScope(s)}>{{ room: "This room", floor: "This floor", building: "Everywhere" }[s]}</B>)}</Actions><Swatches label="Floor" list={FLOOR_FINISHES} value={look.floor} onPick={set("floor")} /><Swatches label="Walls" list={WALL_FINISHES} value={look.wall} onPick={set("wall")} />
      <div className="col tight"><h3>Furniture</h3><Actions><B go={() => commit([{ type: "furnishRoom", roomId: room.id, mode: "suggest" }])}>Furnish for me</B><B go={() => commit([{ type: "furnishRoom", roomId: room.id, mode: "empty" }])}>Empty the room</B></Actions></div></>}
    {ours.length > 0 && <div className="col tight"><h3>Doors and windows</h3><Actions>{ours.map((o) => <B key={o.id} go={() => onSelect(`open:${o.id}`)}>{o.kind === "window" ? "Window" : o.kind === "door" ? "Door" : "Opening"} {lengthText(o.width, units)}</B>)}</Actions></div>}
    <Actions><Link className="btn slim quiet" href={`/p/${id}/review?object=${room.id}`}>Comment</Link>{canResize(room, m) && <B danger go={() => { commit([{ type: "removeRoom", roomId: room.id }]); onSelect(null); }}>Remove room</B>}</Actions></>;
}
function ItemBox({ m, ix, level, units, onSelect, commit, itemId }: Part & { itemId: string }) {
  const i = itemsOn(m, ix, level).find((q) => q.id === itemId); if (!i) return <p className="muted">This piece is on another floor.</p>;
  const set = (e: Partial<{ w: number; d: number; h: number; rot: 0 | 90 | 180 | 270; color: ColorId }>) => commit([{ type: "setItem", itemId, ...e }]);
  return <><div className="col tight"><h2>{CATALOG[i.kind].name}</h2><p className="muted">In {ix.rooms.get(i.roomId)!.name}. Drag it in the plan or in 3D.</p></div>
    <div className="three"><Size label="Width" value={i.w} units={units} onSet={(w) => set({ w })} /><Size label="Depth" value={i.d} units={units} onSet={(d) => set({ d })} /><Size label="Height" value={i.h} units={units} onSet={(h) => set({ h })} /></div>
    <fieldset className="col tight"><legend>Colour</legend><div className="swatches">{COLOR_IDS.map((c) => <button key={c} type="button" className="swatch" title={c} aria-label={c} aria-pressed={i.color === c} style={{ background: COLORS[c] }} onClick={() => set({ color: c })} />)}</div></fieldset>
    <Actions><B go={() => set({ rot: ((i.rot + 90) % 360) as 0 })}>Turn</B><B go={() => commit([{ type: "addItem", roomId: i.roomId, kind: i.kind, rot: i.rot, color: i.color, w: i.w, d: i.d, h: i.h, x: i.x + 0.4, y: i.y + 0.4 }])}>Copy</B><B danger go={() => { commit([{ type: "removeItem", itemId }]); onSelect(null); }}>Remove</B></Actions></>;
}
function OpeningBox({ m, ix, units, onSelect, commit, openingId }: Part & { openingId: string }) {
  const o = m.openings.find((q) => q.id === openingId), wall = o && hostWall(m, ix, o), seg = o && openingSegment(m, ix, o); if (!o || !wall || !seg) return <p className="muted">This opening is no longer there.</p>;
  const len = segmentLength(wall), w = segmentLength(seg), gap = Math.max(0, Math.min(len - w, o.at * len - w / 2)), set = (e: Partial<{ width: number; height: number; sill: number; at: number; style: "auto" }>) => commit([{ type: "setOpening", openingId, ...e }]), styles = o.kind === "window" ? WINDOW_STYLES : DOOR_STYLES, side = o.other.startsWith("out:") ? FACE_PLAIN[o.other.slice(4) as Face] : o.other === "court" ? "Courtyard" : ix.rooms.get(o.other)?.name;
  return <><div className="col tight"><h2>{o.kind === "window" ? "Window" : o.kind === "door" ? "Door" : "Open passage"}</h2><p className="muted">{ix.rooms.get(o.roomId)!.name} to {side?.toLowerCase()}</p></div>
    <div className="two"><Size label="Width" value={w} units={units} onSet={(v) => set({ width: v, at: o.at })} /><Size label="Height" value={o.height} units={units} onSet={(v) => set({ height: v })} />{o.kind === "window" && <Size label="Above the floor" value={o.sill} units={units} onSet={(v) => set({ sill: v })} />}<Size label="Gap to the corner" value={gap} units={units} onSet={(v) => set({ at: Math.min(1, Math.max(0, (v + w / 2) / len)) })} /></div>
    {o.kind !== "passage" && <label className="field"><span>Type</span><select value={o.style} onChange={(e) => set({ style: e.target.value as "auto" })}>{styles.map((s) => <option key={s} value={s}>{OPENING_STYLES[s]}</option>)}</select></label>}
    <Actions><B danger go={() => { commit([{ type: "removeOpening", openingId }]); onSelect(null); }}>Remove</B></Actions></>;
}
function WallBox({ units, commit, a, b }: Part & { a?: Room; b?: Room }) {
  if (!a || !b) return null; const s = sharedWall(a, b);
  return <><div className="col tight"><h2>Inside wall</h2><p className="muted">Between {a.name} and {b.name}{s ? `, ${lengthText(segmentLength(s), units)} long` : ""}. Walls in line with it move together, on every floor, so the structure stays lined up.</p></div>
    <Size label="Move by (use - to go the other way)" value={0} units={units} signed onSet={(by) => commit([{ type: "shiftWall", roomId: a.id, otherId: b.id, by }])} />
    <Actions><B go={() => commit([{ type: "addOpening", roomId: a.id, other: b.id, kind: "door" }])}>Add a door</B><B go={() => commit([{ type: "addOpening", roomId: a.id, other: b.id, kind: "passage" }])}>Add an open passage</B></Actions></>;
}
function FaceBox({ m, ix, level, units, onSelect, commit, face, room }: Part & { face: Face; room?: Room }) {
  const ns = face === "N" || face === "S", wall = room && outsideWall(room, ix.levels.get(room.levelId) ?? level, face), depth = room ? cell(room).d : 0;
  return <><div className="col tight"><h2>{FACE_PLAIN[face]} wall</h2>{room && <p className="muted">Here it belongs to {room.name}.</p>}</div>
    <Size label="Move the whole side out by (use - for in)" value={0} units={units} signed onSet={(by) => commit([{ type: "moveFace", face, by }])} />
    {room && wall && <><h3>Only at {room.name}</h3>{canRecess(m, room) && ns && recessSide(room) === face && <Size label={`Step in by (up to ${lengthText(Math.max(0, depth - 1.8), units)})`} value={room.setback} units={units} onSet={(d) => commit([{ type: "setRecess", roomId: room.id, depth: d, open: room.setback ? room.open : true }])} />}<Actions><B go={() => commit([{ type: "addOpening", roomId: room.id, other: `out:${face}`, kind: "window" }])}>Add a window</B><B go={() => commit([{ type: "addOpening", roomId: room.id, other: `out:${face}`, kind: "door" }])}>Add a door</B><B go={() => onSelect(`room:${room.id}`)}>Open {room.name}</B></Actions></>}
    <Outside m={m} commit={commit} only={["wall", "accent"]} /></>;
}
export function Outside({ m, commit, only }: { m: BuildingModel; commit: Commit; only?: OutsidePart[] }) {
  const base = m.style ? STYLES[m.style].outside : null;
  return <>{(only ?? (Object.keys(OUTSIDE_PARTS) as OutsidePart[])).map((part) => <Swatches key={part} label={OUTSIDE_PARTS[part]} list={PART_FINISHES[part]} value={m.outsideFinish[part] ?? base?.[part] ?? null} onPick={(finish) => commit([{ type: "setOutside", part, finish }])} />)}</>;
}
function BuildingBox({ m, level, units, commit }: Part) {
  const g = m.levels.reduce((x, y) => (y.width > x.width ? y : x)), [side, setSide] = useState<"S" | "N">("S"), [depth, setDepth] = useState(2), slope = Math.round((Math.atan(pitchOf(m)) * 180) / Math.PI);
  return <><div className="col tight"><h2>Whole building</h2><p className="muted">Click a room, wall, door, window or piece of furniture to change it.</p></div>
    <div className="two"><Size label="Width" value={g.width} units={units} onSet={(width) => commit([{ type: "resizeBuilding", width }])} /><Size label="Depth" value={g.depth} units={units} onSet={(d) => commit([{ type: "resizeBuilding", depth: d }])} /></div>
    <fieldset className="col tight"><legend>Outside shape</legend><Actions>{(["S", "N"] as const).map((f) => <B key={f} pressed={side === f} go={() => setSide(f)}>{FACE_PLAIN[f]}</B>)}</Actions><Size label="Step depth" value={depth} units={units} onSet={setDepth} /><Actions>{(["straight", "L", "U", "T", "stepped"] as const).map((shape) => <B key={shape} go={() => commit([{ type: "setShape", shape, side, depth }])}>{shape === "straight" ? "Straight" : shape === "stepped" ? "Stepped" : `${shape} shape`}</B>)}</Actions></fieldset>
    <label className="field"><span>Roof</span><select value={m.roof} onChange={(e) => commit([{ type: "setRoof", roof: e.target.value as BuildingModel["roof"] }])}><option value="flat">Flat</option><option value="gable">Pitched, two sides</option><option value="hip">Pitched, four sides</option></select></label>
    {m.roof !== "flat" && <label className="field"><span>Roof slope, {slope} degrees</span><input type="range" min={6} max={55} defaultValue={slope} key={slope} onPointerUp={(e) => commit([{ type: "setPitch", pitch: Math.tan((Number(e.currentTarget.value) * Math.PI) / 180) }])} onKeyUp={(e) => { const v = Number(e.currentTarget.value); if (v !== slope) commit([{ type: "setPitch", pitch: Math.tan((v * Math.PI) / 180) }]); }} /></label>}
    <Size label={`${level.name}: floor height`} value={level.height} units={units} onSet={(height) => commit([{ type: "setFloorHeight", levelId: level.id, height }])} />
    <Actions><B go={() => commit([{ type: "addFloor" }])}>Add a floor</B><B go={() => commit([{ type: "removeFloor" }])}>Remove top floor</B></Actions></>;
}
