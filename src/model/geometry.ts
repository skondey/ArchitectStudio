// Plan geometry helpers: shared walls between rooms, outside faces and areas.
import type { BuildingModel, Level, Opening, Room } from "./schema";

export const EPS = 0.005;
export const round = (n: number, p = 3) => Math.round(n * 10 ** p) / 10 ** p;
export const area = (r: { w: number; d: number }) => r.w * r.d;

export interface Segment { x1: number; y1: number; x2: number; y2: number }
export const isHorizontal = (s: Segment) => Math.abs(s.y1 - s.y2) < EPS;
export const segmentLength = (s: Segment) => Math.abs(s.x2 - s.x1) + Math.abs(s.y2 - s.y1);

type Rect = { x: number; y: number; w: number; d: number };
/** The wall shared by two rectangles, or null when they only touch at a corner. */
export function sharedWall(a: Rect, b: Rect): Segment | null {
  const x1 = Math.max(a.x, b.x), x2 = Math.min(a.x + a.w, b.x + b.w);
  const y1 = Math.max(a.y, b.y), y2 = Math.min(a.y + a.d, b.y + b.d);
  if (x2 - x1 > EPS && (Math.abs(a.y + a.d - b.y) < EPS || Math.abs(b.y + b.d - a.y) < EPS)) {
    const y = Math.abs(a.y + a.d - b.y) < EPS ? b.y : a.y;
    return { x1, y1: y, x2, y2: y };
  }
  if (y2 - y1 > EPS && (Math.abs(a.x + a.w - b.x) < EPS || Math.abs(b.x + b.w - a.x) < EPS)) {
    const x = Math.abs(a.x + a.w - b.x) < EPS ? b.x : a.x;
    return { x1: x, y1, x2: x, y2 };
  }
  return null;
}

export type Face = "N" | "S" | "E" | "W";
export const FACES: Face[] = ["N", "S", "E", "W"];

/** Which way a room steps back. Only the two long sides of a building do this. */
type Stepped = Rect & { strip?: string; setback?: number };
const steps = (r: Stepped): "N" | "S" | null => (!r.setback ? null : r.strip === "S" ? "S" : r.strip?.startsWith("N") ? "N" : null);
/** The covered outdoor space in front of a room that steps back. */
export function recess(r: Stepped): Rect | null {
  const to = steps(r);
  return to ? { x: r.x, y: to === "S" ? r.y + r.d : r.y - r.setback!, w: r.w, d: r.setback! } : null;
}
/** A room together with its porch, veranda or balcony. */
export function cell(r: Stepped): Rect {
  const to = steps(r);
  return to ? { x: r.x, y: to === "N" ? r.y - r.setback! : r.y, w: r.w, d: r.d + r.setback! } : r;
}
/** Walls of neighbouring rooms that face into a porch, veranda or balcony. */
export function recessSides(rooms: Room[]): { a: string; seg: Segment }[] {
  const out: { a: string; seg: Segment }[] = [];
  for (const o of rooms) { const c = recess(o); if (c) for (const b of rooms) if (b !== o) { const seg = sharedWall(b, c); if (seg) out.push({ a: b.id, seg }); } }
  return out;
}

/** The part of a room's edge that is on the outside of its floor, if any. */
export function outsideWall(room: Stepped, level: Pick<Level, "width" | "depth">, face: Face): Segment | null {
  const { x, y, w, d } = room, to = steps(room);
  if (to && face === to) return to === "S" ? { x1: x, y1: y + d, x2: x + w, y2: y + d } : { x1: x, y1: y, x2: x + w, y2: y };
  if (face === "N" && y < EPS) return { x1: x, y1: 0, x2: x + w, y2: 0 };
  if (face === "S" && Math.abs(y + d - level.depth) < EPS) return { x1: x, y1: level.depth, x2: x + w, y2: level.depth };
  if (face === "W" && x < EPS) return { x1: 0, y1: y, x2: 0, y2: y + d };
  if (face === "E" && Math.abs(x + w - level.width) < EPS) return { x1: level.width, y1: y, x2: level.width, y2: y + d };
  return null;
}

/** Edges facing the courtyard behave like outside walls. */
export function courtWall(room: Rect, court: Rect | null): Segment | null {
  return court ? sharedWall(room, court) : null;
}

export interface ModelIndex { rooms: Map<string, Room>; levels: Map<string, Level>; byLevel: Map<string, Room[]> }
export function indexModel(m: BuildingModel): ModelIndex {
  const byLevel = new Map<string, Room[]>(m.levels.map((l) => [l.id, []]));
  for (const r of m.rooms) byLevel.get(r.levelId)?.push(r);
  return { rooms: new Map(m.rooms.map((r) => [r.id, r])), levels: new Map(m.levels.map((l) => [l.id, l])), byLevel };
}

/** The wall that hosts an opening, or null when that wall no longer exists. */
export function hostWall(m: BuildingModel, ix: ModelIndex, o: Opening): Segment | null {
  const room = ix.rooms.get(o.roomId), level = ix.levels.get(o.levelId);
  if (!room || !level) return null;
  if (o.other.startsWith("out:")) return outsideWall(room, level, o.other.slice(4) as Face);
  if (o.other === "court") return courtWall(room, m.courtyard);
  const other = ix.rooms.get(o.other);
  return other ? sharedWall(room, other) : null;
}

/** Where an opening sits on the plan. It is kept inside its wall. */
export function openingSegment(m: BuildingModel, ix: ModelIndex, o: Opening): Segment | null {
  const wall = hostWall(m, ix, o);
  if (!wall) return null;
  const len = segmentLength(wall), half = Math.min(o.width, len) / 2;
  const c = Math.min(Math.max(o.at * len, half), len - half);
  return isHorizontal(wall)
    ? { x1: wall.x1 + c - half, y1: wall.y1, x2: wall.x1 + c + half, y2: wall.y1 }
    : { x1: wall.x1, y1: wall.y1 + c - half, x2: wall.x1, y2: wall.y1 + c + half };
}

/** Interior walls (once each) and outside walls of one floor. */
export function wallLines(m: BuildingModel, ix: ModelIndex, level: Level) {
  const rooms = ix.byLevel.get(level.id)!;
  const inside: { a: string; b: string; seg: Segment }[] = [], outside: { a: string; seg: Segment }[] = [];
  rooms.forEach((a, i) => {
    for (const b of rooms.slice(i + 1)) { const seg = sharedWall(a, b); if (seg) inside.push({ a: a.id, b: b.id, seg }); }
    for (const f of FACES) { const seg = outsideWall(a, level, f); if (seg) outside.push({ a: a.id, seg }); }
    const seg = courtWall(a, m.courtyard); if (seg) outside.push({ a: a.id, seg });
  });
  outside.push(...recessSides(rooms));
  return { inside, outside };
}
