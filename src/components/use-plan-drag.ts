"use client";
// Dragging on the floor plan. A room can be dragged to a new place beside any
// room, and the walls of the selected room can be dragged to resize it. Nothing
// changes until the user applies the preview: a drop only proposes an edit.
import { useCallback, useMemo, useRef, useState } from "react";
import type { Shape } from "@/drawings/shapes";
import { cellBox, movableWalls, type Edit } from "@/model/edit";
import type { ModelIndex } from "@/model/geometry";
import type { BuildingModel, Room } from "@/model/schema";

type Wall = ReturnType<typeof movableWalls>[number];
type Drag = { kind: "room"; from: string; x: number; y: number; on: boolean } | { kind: "wall"; wall: Wall; x: number; y: number; scale: number; on: boolean };
type Mark = { kind: "room"; target: string; after: boolean } | { kind: "wall"; wall: Wall; delta: number } | null;
/** Wall handles are shapes with these ids, so they are never mistaken for rooms. */
export const WALL_PREFIX = "wall:";
const snap = (v: number) => Math.round(v / 0.05) * 0.05;
const near = (r: Room, x: number, y: number) => Math.hypot(Math.max(r.x - x, 0, x - (r.x + r.w)), Math.max(r.y - y, 0, y - (r.y + r.d)));

export function usePlanDrag({ enabled, m, ix, levelId, selected, onSelect, propose }: { enabled: boolean; m: BuildingModel; ix: ModelIndex; levelId: string; selected: string | null; onSelect: (id: string) => void; propose: (edits: Edit[]) => void }) {
  const node = useRef<HTMLDivElement | null>(null), drag = useRef<Drag | null>(null), [mark, setMark] = useState<Mark>(null);
  const host = useCallback((el: HTMLDivElement | null) => { node.current = el; }, []);
  const toModel = useCallback((e: React.PointerEvent) => {
    const svg = node.current?.querySelector("svg"), ctm = svg?.getScreenCTM(); if (!svg || !ctm) return null;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse()); return { x: p.x, y: p.y, scale: ctm.a };
  }, []);
  const cancel = () => { drag.current = null; setMark(null); };
  /** Where a dropped room would land: beside the nearest room, on the near side of its middle. */
  const target = (e: React.PointerEvent, from: string) => {
    const p = toModel(e); if (!p) return null;
    const rooms = (ix.byLevel.get(levelId) ?? []).filter((r) => r.role === "room" && r.strip !== "block" && r.id !== from);
    const best = rooms.sort((a, b) => near(a, p.x, p.y) - near(b, p.x, p.y))[0]; if (!best) return null;
    const box = cellBox(m, best), vertical = best.strip === "W" || best.strip === "E";
    return { room: best, after: vertical ? p.y > box.y + box.d / 2 : p.x > box.x + box.w / 2 };
  };
  const down = (e: React.PointerEvent) => {
    drag.current = null; if (!enabled || e.button > 0) return;
    const id = (e.target as Element).closest("[data-room]")?.getAttribute("data-room"); if (!id) return;
    if (id.startsWith(WALL_PREFIX)) {
      const [, , a, b] = id.split(":"), room = ix.rooms.get(a), p = toModel(e), wall = room && movableWalls(m, room).find((w) => (w.roomId === a && w.otherId === b) || (w.roomId === b && w.otherId === a));
      if (wall && p) drag.current = { kind: "wall", wall, x: e.clientX, y: e.clientY, scale: p.scale, on: false };
    } else drag.current = { kind: "room", from: id, x: e.clientX, y: e.clientY, on: false };
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current; if (!d || (!d.on && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 8)) return;
    if (!d.on) { d.on = true; try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* the drag still works without capture */ } }
    if (d.kind === "wall") setMark({ kind: "wall", wall: d.wall, delta: snap(((d.wall.vertical ? e.clientY - d.y : e.clientX - d.x)) / d.scale) });
    else { const t = target(e, d.from); setMark(t ? { kind: "room", target: t.room.id, after: t.after } : null); }
  };
  const up = (e: React.PointerEvent) => {
    const d = drag.current; drag.current = null; setMark(null); if (!d?.on) return;
    if (d.kind === "wall") { const by = snap((d.wall.vertical ? e.clientY - d.y : e.clientX - d.x) / d.scale); if (Math.abs(by) >= 0.05) propose([{ type: "moveWall", roomId: d.wall.roomId, otherId: d.wall.otherId, by: Math.round(by * 100) / 100 }]); return; }
    const t = target(e, d.from); if (!t) return;
    onSelect(d.from); propose([{ type: "moveRoom", roomId: d.from, nearId: t.room.id, after: t.after }]);
  };
  /** Shapes drawn on top of the plan: the handles on the selected room's walls and the marker for the drop. */
  const extra = useMemo<Shape[]>(() => {
    if (!enabled) return [];
    const out: Shape[] = [], room = selected ? ix.rooms.get(selected) : undefined;
    if (room && room.levelId === levelId && !mark) for (const w of movableWalls(m, room)) {
      const mid = (w.from + w.to) / 2, len = Math.min(1.2, (w.to - w.from) * 0.6);
      out.push(w.vertical ? { t: "rect", x: mid - len / 2, y: w.at - 0.14, w: len, h: 0.28, fill: "accent", stroke: "paper", sw: 0.05, id: `${WALL_PREFIX}y:${w.roomId}:${w.otherId}` } : { t: "rect", x: w.at - 0.14, y: mid - len / 2, w: 0.28, h: len, fill: "accent", stroke: "paper", sw: 0.05, id: `${WALL_PREFIX}x:${w.roomId}:${w.otherId}` });
    }
    if (mark?.kind === "room") {
      const r = ix.rooms.get(mark.target); if (r) { const b = cellBox(m, r), vertical = r.strip === "W" || r.strip === "E"; out.push({ t: "rect", x: b.x, y: b.y, w: b.w, h: b.d, fill: "none", stroke: "accent", sw: 0.12, dash: true }, vertical ? { t: "line", x1: b.x, y1: mark.after ? b.y + b.d : b.y, x2: b.x + b.w, y2: mark.after ? b.y + b.d : b.y, stroke: "accent", sw: 0.35 } : { t: "line", x1: mark.after ? b.x + b.w : b.x, y1: b.y, x2: mark.after ? b.x + b.w : b.x, y2: b.y + b.d, stroke: "accent", sw: 0.35 }); }
    }
    if (mark?.kind === "wall") { const w = mark.wall, at = w.at + mark.delta; out.push(w.vertical ? { t: "line", x1: w.from, y1: at, x2: w.to, y2: at, stroke: "accent", sw: 0.25, dash: true } : { t: "line", x1: at, y1: w.from, x2: at, y2: w.to, stroke: "accent", sw: 0.25, dash: true }, { t: "text", x: w.vertical ? (w.from + w.to) / 2 : at + 0.3, y: w.vertical ? at - 0.3 : (w.from + w.to) / 2, text: `${mark.delta > 0 ? "+" : ""}${mark.delta.toFixed(2)} m`, size: 0.5, bold: true, tone: "accent", anchor: w.vertical ? "middle" : "start" }); }
    return out;
  }, [enabled, selected, levelId, m, ix, mark]);
  const handlers = { onPointerDown: down, onPointerMove: move, onPointerUp: up, onPointerCancel: cancel, onKeyDown: (e: React.KeyboardEvent) => { if (e.key === "Escape") cancel(); } };
  return [extra, host, handlers] as const;
}
