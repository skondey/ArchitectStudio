// Edits to a building model. Each edit is a pure function: it returns a new
// model plus a plain list of what changed, so the app can show a preview first.
import { z } from "zod";
import { CATALOG, COLOR_IDS, FLOOR_IDS, FINISHES, ITEM_KINDS, OPENING_STYLES, OUTSIDE_PARTS, PART_FINISHES, STYLE_IDS, STYLES, WALL_IDS, type OpeningStyle, type OutsidePart } from "./catalog";
import { doorZones, findPlace, footprint, isAuto, itemsIn } from "./furniture";
import { area, cell, courtWall, EPS, FACES, hostWall, indexModel, outsideWall, round, segmentLength, sharedWall, type Face } from "./geometry";
import { autoOpenings, floorName, FRESH } from "./generate";
import { SPACE_CATEGORIES, type BuildingModel, type Item, type Opening, type Room } from "./schema";
import { sizeFor, standardFor } from "./standards";

const id = z.string().min(1).max(60), openingStyle = z.enum(Object.keys(OPENING_STYLES) as [OpeningStyle, ...OpeningStyle[]]), rotation = z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]);
export const editSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("renameRoom"), roomId: id, name: z.string().trim().min(1).max(60) }),
  z.object({ type: z.literal("resizeRoom"), roomId: id, length: z.number().min(1).max(200) }),
  z.object({ type: z.literal("swapRooms"), roomId: id, otherId: id }),
  z.object({ type: z.literal("addRoom"), levelId: id, name: z.string().trim().min(1).max(60), category: z.enum(SPACE_CATEGORIES), area: z.number().min(2).max(2000).optional(), /** Also carve an ensuite out of the new room. The area is then the bedroom alone. */ ensuite: z.boolean().optional() }),
  /** A room carved out of another room, such as an ensuite in a bedroom. */
  z.object({ type: z.literal("addRoomInside"), hostId: id, name: z.string().trim().min(1).max(60), category: z.enum(SPACE_CATEGORIES).optional(), area: z.number().min(1).max(200).optional() }),
  /** Moves the wall between two side-by-side rooms. The first room grows by this many metres, the second shrinks. */
  z.object({ type: z.literal("moveWall"), roomId: id, otherId: id, by: z.number().min(-100).max(100) }),
  /** Moves a room to sit next to another room, on the same floor. */
  z.object({ type: z.literal("moveRoom"), roomId: id, nearId: id, after: z.boolean() }),
  z.object({ type: z.literal("removeRoom"), roomId: id }),
  /** Exact size of a room in plan. Where neighbours cannot give the space, the building grows or shrinks. */
  z.object({ type: z.literal("setRoomSize"), roomId: id, w: z.number().min(0.9).max(200).optional(), d: z.number().min(0.9).max(200).optional() }),
  /** Moves the wall between any two rooms, on every floor at once, so stairs and shafts stay in line. */
  z.object({ type: z.literal("shiftWall"), roomId: id, otherId: id, by: z.number().min(-50).max(50) }),
  /** Overall outside size. Stairs, lifts and corridors keep theirs. */
  z.object({ type: z.literal("resizeBuilding"), width: z.number().min(4).max(200).optional(), depth: z.number().min(4).max(200).optional() }),
  /** Moves one outside wall. A positive number makes the building bigger. */
  z.object({ type: z.literal("moveFace"), face: z.enum(["N", "S", "E", "W"]), by: z.number().min(-50).max(50) }),
  /** Steps the outside wall of a front or back room inwards. "open" leaves a notch, otherwise a covered porch or balcony. */
  z.object({ type: z.literal("setRecess"), roomId: id, depth: z.number().min(0).max(12), open: z.boolean() }),
  z.object({ type: z.literal("setShape"), shape: z.enum(["straight", "L", "U", "T", "stepped"]), side: z.enum(["N", "S"]), depth: z.number().min(0.5).max(12) }),
  z.object({ type: z.literal("setRoomUse"), roomId: id, category: z.enum(SPACE_CATEGORIES) }),
  z.object({ type: z.literal("setOpening"), openingId: id, width: z.number().min(0.5).max(12).optional(), height: z.number().min(0.4).max(6).optional(), sill: z.number().min(0).max(3).optional(), at: z.number().min(0).max(1).optional(), style: openingStyle.optional() }),
  /** "other" is out:N, out:S, out:E, out:W, court, or the id of the room next door. */
  z.object({ type: z.literal("addOpening"), roomId: id, other: id, kind: z.enum(["door", "window", "passage"]), at: z.number().min(0).max(1).optional(), width: z.number().min(0.5).max(12).optional(), height: z.number().min(0.4).max(6).optional(), sill: z.number().min(0).max(3).optional(), style: openingStyle.optional() }),
  z.object({ type: z.literal("addItem"), roomId: id, kind: z.enum(ITEM_KINDS), x: z.number().optional(), y: z.number().optional(), rot: rotation.optional(), color: z.enum(COLOR_IDS).optional(), w: z.number().min(0.1).max(12).optional(), d: z.number().min(0.1).max(12).optional(), h: z.number().min(0.01).max(6).optional() }),
  z.object({ type: z.literal("setItem"), itemId: id, x: z.number().optional(), y: z.number().optional(), rot: rotation.optional(), color: z.enum(COLOR_IDS).optional(), w: z.number().min(0.1).max(12).optional(), d: z.number().min(0.1).max(12).optional(), h: z.number().min(0.01).max(6).optional() }),
  z.object({ type: z.literal("removeItem"), itemId: id }),
  /** "suggest" goes back to the arrangement the app works out. "empty" clears the room. */
  z.object({ type: z.literal("furnishRoom"), roomId: id, mode: z.enum(["suggest", "empty"]) }),
  /** Null goes back to the finish that comes with the style. */
  z.object({ type: z.literal("setFinish"), roomId: id, surface: z.enum(["floor", "wall"]), finish: z.enum([...FLOOR_IDS, ...WALL_IDS]).nullable(), scope: z.enum(["room", "floor", "building"]) }),
  z.object({ type: z.literal("setStyle"), style: z.enum(STYLE_IDS) }),
  z.object({ type: z.literal("setOutside"), part: z.enum(Object.keys(OUTSIDE_PARTS) as [OutsidePart, ...OutsidePart[]]), finish: z.string().max(30) }),
  z.object({ type: z.literal("setPitch"), pitch: z.number().min(0.1).max(1.5) }),
  z.object({ type: z.literal("removeOpening"), openingId: id }),
  z.object({ type: z.literal("addFloor") }),
  z.object({ type: z.literal("removeFloor") }),
  z.object({ type: z.literal("setRoof"), roof: z.enum(["flat", "gable", "hip"]) }),
  z.object({ type: z.literal("setFloorHeight"), levelId: id, height: z.number().min(2.4).max(9) }),
]);
export type Edit = z.infer<typeof editSchema>;
export interface EditResult { model: BuildingModel; changes: string[]; warnings: string[] }
export class EditError extends Error {}

export const MIN_ROOM = 1.2;
const isVertical = (strip: string) => strip === "W" || strip === "E";
export const roomLength = (r: Room) => (isVertical(r.strip) ? r.d : r.w);
const start = (r: Room) => (isVertical(r.strip) ? r.y : r.x);
/** Rooms that share a cell move and stretch together: a flat, or a room with rooms carved out of it. */
const rootOf = (rooms: Room[], r: Room): Room => { let at = r; for (let i = 0; i < 6 && at.within; i++) at = rooms.find((x) => x.id === at.within) ?? at; return at; };
export const canResize = (r: Room, m?: BuildingModel) => r.role !== "corridor" && r.role !== "stair" && r.role !== "lift" && r.strip !== "block" && !r.unit && !r.within && !(m && m.rooms.some((x) => x.within === r.id));

/** Rooms in one strip of one floor, in order. A flat counts as one block. */
function stripCells(m: BuildingModel, levelId: string, strip: string): Room[][] {
  const cells = new Map<string, Room[]>();
  for (const r of m.rooms) if (r.levelId === levelId && r.strip === strip) { const key = r.unit ?? rootOf(m.rooms, r).id; cells.set(key, [...(cells.get(key) ?? []), r]); }
  return [...cells.values()].sort((a, b) => Math.min(...a.map(start)) - Math.min(...b.map(start)));
}
const cellSpan = (cell: Room[]) => {
  const s = Math.min(...cell.map(start));
  return { start: s, length: Math.max(...cell.map((r) => start(r) + roomLength(r))) - s };
};
/** Moves and stretches a cell along its strip. */
function placeCell(cell: Room[], to: { start: number; length: number }) {
  const from = cellSpan(cell), k = to.length / from.length;
  for (const r of cell) {
    const s = round(to.start + (start(r) - from.start) * k), l = round(roomLength(r) * k);
    if (isVertical(r.strip)) { r.y = s; r.d = l; } else { r.x = s; r.w = l; }
  }
}
/** Lays cells out one after another so they fill the same total length. */
function relay(cells: Room[][], lengths: number[], from: number, total: number) {
  const sum = lengths.reduce((a, b) => a + b, 0);
  let at = from;
  cells.forEach((cell, i) => {
    const length = i === cells.length - 1 ? from + total - at : round((lengths[i] / sum) * total);
    placeCell(cell, { start: at, length });
    at += length;
  });
}

/** A floor can get longer when it has one simple corridor and the floors below reach at least as far. */
function canLengthen(m: BuildingModel, levelId: string, by: number) {
  const level = m.levels.find((l) => l.id === levelId)!, rooms = m.rooms.filter((r) => r.levelId === levelId);
  return !m.courtyard && by <= level.width / 2 && level.width + by <= 200 && rooms.every((r) => ["S", "N1", "core", "corridor"].includes(r.strip)) && rooms.filter((r) => r.role === "stair").length < 2
    && m.levels.every((l) => l.index >= level.index || l.width >= level.width + by - EPS);
}

/** Keeps doors and windows the user already has; adds any that are now missing. */
function refreshOpenings(m: BuildingModel, removed: Set<string>) {
  const ix = indexModel(m), old = new Map(m.openings.map((o) => [o.id, o])), fresh = autoOpenings(m).filter((o) => !removed.has(o.id)), names = new Set(fresh.map((o) => o.id));
  const kept = (o: Opening) => { const s = hostWall(m, ix, o); return !!s && segmentLength(s) > 0.55; };
  m.openings = fresh.map((o) => { const o0 = old.get(o.id); return o0?.fixed ? o0 : o0 ? { ...o, width: o0.width } : o; })
    .concat(m.openings.filter((o) => o.fixed && !names.has(o.id) && kept(o))).filter((o) => ix.rooms.has(o.roomId));
}

/** Stretches part of the plan. Every edge on every floor goes through the same rule, so rooms that touched still touch. */
function remap(m: BuildingModel, axis: "x" | "y", f: (v: number) => number) {
  const F = (v: number) => round(f(v)), size = axis === "x" ? "w" : "d", total = axis === "x" ? "width" : "depth";
  const stretch = (r: { x: number; y: number; w: number; d: number }) => { const a = F(r[axis]), b = F(r[axis] + r[size]); r[axis] = a; r[size] = round(b - a); };
  for (const r of m.rooms) {
    if (axis === "y" && r.setback) { const c = { ...cell(r) }; stretch(c); r.d = round(c.d - r.setback); r.y = r.strip === "S" ? c.y : round(c.y + r.setback); } else stretch(r);
  }
  if (m.courtyard) stretch(m.courtyard);
  for (const o of m.outside) { const far = o[axis] + o[size] <= EPS; if (!far) o[axis] = F(o[axis]); }
  for (const l of m.levels) l[total] = F(l[total]);
}
/** Outside pieces beyond the building simply shift: the last slope continues at 1. */
const bend = (from: number, to: number, by: number) => (v: number) => (v <= from ? v : v >= to ? v + by : from + ((v - from) * (to - from + by)) / (to - from));
/** Rooms must stay usable, and stairs and lifts must not shrink. */
function checkSizes(before: BuildingModel, m: BuildingModel) {
  const old = new Map(before.rooms.map((r) => [r.id, r]));
  for (const r of m.rooms) {
    const o = old.get(r.id); if (!o) continue;
    for (const k of ["w", "d"] as const) {
      if (r[k] >= o[k] - 0.02) continue;
      if (r.role === "stair" || r.role === "lift") throw new EditError(`${r.name} would get too small to use. Move a different wall.`);
      if (r[k] < 1 - EPS) throw new EditError(`${r.name} would be only ${r[k].toFixed(2)} m. The smallest is 1.00 m.`);
    }
  }
}
export const recessSide = (r: Room): Face | null => (r.strip === "S" ? "S" : r.strip.startsWith("N") ? "N" : null);
/** True for a room whose outside wall can step in or out. */
export const canRecess = (m: BuildingModel, r: Room) => { const f = recessSide(r), l = m.levels.find((x) => x.id === r.levelId); return !!f && !!l && l.index >= 0 && !!outsideWall(r, l, f); };
function recessTo(r: Room, depth: number, open: boolean) {
  const c = cell(r), full = c.d, at = c.y, next = round(Math.min(depth, 12));
  if (full - next < 1.8) throw new EditError(`${r.name} is ${full.toFixed(2)} m deep, so its outside wall can step in by ${Math.max(0, full - 1.8).toFixed(2)} m at most.`);
  r.setback = next; r.d = round(full - next); r.y = r.strip === "S" ? round(at) : round(at + next); r.open = next > 0 && open;
}
/** Doors and windows on the same wall must not sit on top of each other. */
function checkOpening(m: BuildingModel, o: Opening) {
  const ix = indexModel(m), wall = hostWall(m, ix, o), level = ix.levels.get(o.levelId)!;
  if (!wall) throw new EditError("That wall no longer exists.");
  const len = segmentLength(wall); if (o.width > len - 0.08) throw new EditError(`This wall is ${len.toFixed(2)} m long. The widest opening that fits is ${Math.max(0.5, len - 0.1).toFixed(2)} m.`);
  if (o.sill + o.height > level.height - 0.1 + EPS) throw new EditError(`The top would be above the ceiling. Sill and height together can be ${(level.height - 0.1).toFixed(2)} m at most on this floor.`);
  o.at = round(Math.min(Math.max(o.at, (o.width / 2 + 0.02) / len), 1 - (o.width / 2 + 0.02) / len), 4);
  const span = (p: Opening) => { const c = Math.min(Math.max(p.at * len, p.width / 2), len - p.width / 2); return [c - p.width / 2, c + p.width / 2]; }, [a, b] = span(o);
  const same = (p: Opening) => p !== o && p.levelId === o.levelId && ((p.roomId === o.roomId && p.other === o.other) || (p.roomId === o.other && p.other === o.roomId));
  const clash = m.openings.find((p) => { if (!same(p)) return false; const [c, d] = span(p); return a < d - 0.02 && c < b - 0.02 && o.sill < p.sill + p.height && p.sill < o.sill + o.height; });
  if (clash) throw new EditError(`There is already a ${clash.kind === "window" ? "window" : "door"} there. Move it first, or choose a narrower size.`);
}
/** Saves a suggested arrangement in the model, so its pieces can be changed. */
function ownFurniture(m: BuildingModel, r: Room) {
  if (r.furnished === "custom") return;
  m.furniture.push(...itemsIn(m, indexModel(m), r).map((i) => ({ ...i }))); r.furnished = "custom";
}
function fitItem(m: BuildingModel, i: Item, r: Room) {
  const f = footprint(i); if (f.w > r.w + EPS || f.d > r.d + EPS) throw new EditError(`${CATALOG[i.kind].name} is too big for ${r.name}. Turn it or make it smaller.`);
  i.x = round(Math.min(Math.max(i.x, r.x + f.w / 2), r.x + r.w - f.w / 2)); i.y = round(Math.min(Math.max(i.y, r.y + f.d / 2), r.y + r.d - f.d / 2)); i.roomId = r.id;
}
/** After a plan change, saved pieces keep their distance to the nearer walls of their room. */
function carryFurniture(before: BuildingModel, m: BuildingModel, warnings: string[]) {
  if (!m.furniture.length) return;
  const old = new Map(before.rooms.map((r) => [r.id, r])), now = new Map(m.rooms.map((r) => [r.id, r])), lost: string[] = [];
  m.furniture = m.furniture.filter((i) => {
    const r = now.get(i.roomId), o = old.get(i.roomId); if (!r) return false; if (!o) return true;
    if (o.x === r.x && o.y === r.y && o.w === r.w && o.d === r.d) return true;
    i.x = i.x - o.x <= o.w / 2 ? r.x + (i.x - o.x) : r.x + r.w - (o.x + o.w - i.x); i.y = i.y - o.y <= o.d / 2 ? r.y + (i.y - o.y) : r.y + r.d - (o.y + o.d - i.y);
    try { fitItem(m, i, r); return true; } catch { lost.push(`${CATALOG[i.kind].name.toLowerCase()} in ${r.name}`); return false; }
  });
  if (lost.length) warnings.push(`No longer fits and was taken out: ${lost.slice(0, 4).join(", ")}${lost.length > 4 ? ` and ${lost.length - 4} more` : ""}.`);
}

/**
 * A bedroom that comes with its own bathroom: the room first, then an ensuite carved out of it.
 * The bedroom keeps the size asked for once the ensuite is taken out of it. Making space for it still comes
 * from the other rooms on that side of the floor, as for any new room, and the preview says how much.
 */
function addWithEnsuite(source: BuildingModel, edit: Extract<Edit, { type: "addRoom" }>): EditResult {
  const bedroom = sizeFor(edit.name, edit.area), suite = sizeFor("Ensuite");
  if (!source.levels.some((l) => l.id === edit.levelId)) throw new EditError("That floor no longer exists.");
  let total = bedroom + suite, last: EditResult | undefined;
  // The room is made big enough that it still has its full size after the ensuite is taken out of it.
  // The second pass corrects for an ensuite that comes out larger than its typical size.
  for (let pass = 0; pass < 2; pass++) {
    const first = applyEdit(source, { ...edit, ensuite: false, area: total });
    const added = first.model.rooms.find((r) => !source.rooms.some((s) => s.id === r.id));
    if (!added) throw new EditError("The room could not be added.");
    added.target = bedroom;
    let second: EditResult;
    try { second = applyEdit(first.model, { type: "addRoomInside", hostId: added.id, name: "Ensuite", area: suite }); }
    catch (e) { if (e instanceof EditError) throw new EditError(`${edit.name} could not be given an ensuite. ${e.message}`); throw e; }
    const host = second.model.rooms.find((r) => r.id === added.id), inner = second.model.rooms.find((r) => r.within === added.id);
    last = { model: second.model, changes: [...first.changes, ...second.changes], warnings: [...first.warnings, ...second.warnings] };
    if (!host || !inner || area(host) >= bedroom * 0.97) break;
    total = bedroom + area(inner);
  }
  // Say plainly when neighbours pay for the new room, and what would avoid it.
  const lost = source.rooms.filter((s) => s.role === "room" && !s.within).map((s) => ({ s, n: last!.model.rooms.find((x) => x.id === s.id) })).filter((x) => x.n && area(x.n) < area(x.s) * 0.88);
  if (lost.length) last!.warnings.unshift(`The new room takes space from its neighbours: ${lost.slice(0, 3).map((x) => `${x.s.name} goes from ${round(area(x.s), 1)} to ${round(area(x.n!), 1)} m²`).join(", ")}${lost.length > 3 ? " and others" : ""}. To keep them their size, add it on another floor, or make the house wider first.`);
  return last!;
}
export function applyEdit(source: BuildingModel, edit: Edit): EditResult {
  if (edit.type === "addRoom" && edit.ensuite) return addWithEnsuite(source, edit);
  const m = structuredClone(source);
  const changes: string[] = [], warnings: string[] = [];
  const room = (rid: string) => { const r = m.rooms.find((x) => x.id === rid); if (!r) throw new EditError("That room no longer exists."); return r; };
  // Openings the user deleted must stay deleted when the rest are refreshed.
  const auto = new Set(autoOpenings(source).map((o) => o.id));
  for (const o of source.openings) auto.delete(o.id);
  const before = new Map(source.rooms.map((r) => [r.id, area(r)]));
  let refresh = true;

  switch (edit.type) {
    case "renameRoom": { const r = room(edit.roomId); changes.push(`${r.name} is now called ${edit.name}.`); r.name = edit.name; refresh = false; break; }
    case "resizeRoom": {
      const r = room(edit.roomId);
      if (!canResize(r, m)) throw new EditError(`${r.name} keeps its size because other floors or rooms depend on it.`);
      const cells = stripCells(m, r.levelId, r.strip), i = cells.findIndex((c) => c.includes(r)), lengths = cells.map((c) => cellSpan(c).length), delta = edit.length - lengths[i];
      const least = (k: number) => (cells[k].length > 1 ? 7 : MIN_ROOM), spare = cells.map((_, k) => (k === i ? 0 : Math.max(0, lengths[k] - least(k)))), total = spare.reduce((x, y) => x + y, 0);
      const from = cellSpan(cells[0]).start, sum = lengths.reduce((x, y) => x + y, 0);
      // Take space from the longer neighbour, so small rooms are not squeezed.
      const j = (lengths[i + 1] ?? -1) >= (lengths[i - 1] ?? -1) ? i + 1 : i - 1;
      const extend = delta > 0 && canLengthen(m, r.levelId, delta);
      /** Smallest length that still gives the neighbour 90% of the size asked for. */
      const wanted = (k: number) => Math.max(least(k), cells[k].length === 1 && cells[k][0].target ? (cells[k][0].target * 0.9 * lengths[k]) / area(cells[k][0]) : 0);
      if (cells[j] && lengths[j] - delta >= (extend ? wanted(j) : least(j))) relay(cells, lengths.map((l, k) => (k === i ? edit.length : k === j ? l - delta : l)), from, sum);
      // Then ask every room on this side for a fair share.
      else if (delta > 0 && !extend && total >= delta) relay(cells, lengths.map((l, k) => (k === i ? edit.length : l - (spare[k] / total) * delta)), from, sum);
      // When taking space would squeeze other rooms, the floor itself gets longer and nothing is squeezed.
      else if (extend) {
        const level = m.levels.find((l) => l.id === r.levelId)!, old = level.width, other = stripCells(m, level.id, r.strip === "S" ? "N1" : "S");
        relay(cells, lengths.map((l, k) => (k === i ? edit.length : l)), from, sum + delta);
        if (other.length) { const ls = other.map((c) => cellSpan(c).length); relay(other, ls, cellSpan(other[0]).start, ls.reduce((x, y) => x + y, 0) + delta); }
        for (const c of m.rooms) if (c.levelId === level.id && c.role === "corridor") c.w = round(c.w + delta);
        level.width = round(old + delta);
        if (level.index === 0) for (const o of m.outside) if (o.x >= old - EPS) o.x = round(o.x + delta);
        changes.push(`${level.name} is ${round(delta, 2)} m longer to make space.`);
      } else throw new EditError(delta < 0 ? `${r.name} fills this side of the floor, so there is no wall to move.` : `${r.name} can grow to ${round(lengths[i] + total, 1)} m at most on this side of the floor. For more, change its size in the brief and choose a new layout.`);
      break;
    }
    case "swapRooms": {
      const a = room(edit.roomId), b = room(edit.otherId);
      if (a.levelId !== b.levelId || a.strip !== b.strip || !canResize(a, m) || !canResize(b, m)) throw new EditError("These two rooms cannot trade places. Choose rooms on the same side of the same floor.");
      const cells = stripCells(m, a.levelId, a.strip), i = cells.findIndex((c) => c.includes(a)), j = cells.findIndex((c) => c.includes(b));
      const from = cellSpan(cells[0]).start, lengths = cells.map((c) => cellSpan(c).length), total = lengths.reduce((x, y) => x + y, 0);
      [cells[i], cells[j]] = [cells[j], cells[i]]; [lengths[i], lengths[j]] = [lengths[j], lengths[i]];
      relay(cells, lengths, from, total);
      changes.push(`${a.name} and ${b.name} traded places.`);
      break;
    }
    case "addRoom": {
      const level = m.levels.find((l) => l.id === edit.levelId);
      if (!level) throw new EditError("That floor no longer exists.");
      const want = sizeFor(edit.name, edit.area);
      const strips = [...new Set(m.rooms.filter((r) => r.levelId === level.id && !["core", "corridor", "block"].includes(r.strip)).map((r) => r.strip))];
      const options = strips.map((s) => { const cells = stripCells(m, level.id, s); const total = cells.reduce((n, c) => n + cellSpan(c).length, 0); const across = cells[0].map(cell), d = isVertical(s) ? cells[0][0].w : Math.max(...across.map((r) => r.y + r.d)) - Math.min(...across.map((r) => r.y)); return { s, cells, total, d, need: Math.max(MIN_ROOM, want / d) }; })
        .sort((p, q) => p.need / p.total - q.need / q.total);
      const o = options[0];
      if (!o || o.need > o.total * 0.6) throw new EditError("That room is too large for this floor. Add a floor, or choose a smaller size.");
      const first = o.cells[0][0], cell0 = cellSpan(o.cells[0]);
      const cross = isVertical(o.s) ? { x: Math.min(...o.cells[0].map((r) => r.x)), w: o.d } : { y: Math.min(...o.cells[0].map((r) => cell(r).y)), d: o.d };
      const fresh: Room = { ...first, ...(isVertical(o.s) ? { y: 0, d: o.need } : { x: 0, w: o.need }), ...cross, id: `R${m.nextId++}`, name: edit.name, category: edit.category, role: "room", stepFree: false, spaceId: null, target: want, unit: null, setback: 0, within: null, ...FRESH } as Room;
      m.rooms.push(fresh);
      const cells = [...o.cells, [fresh]], others = o.cells.map((c) => cellSpan(c).length);
      relay(cells, [...others.map((l) => (l * (o.total - o.need)) / others.reduce((a, b) => a + b, 0)), o.need], cell0.start, o.total);
      changes.push(`${edit.name} added to ${level.name}. The other rooms on that side get narrower to make space.`);
      break;
    }
    case "addRoomInside": {
      const host = room(edit.hostId), std = standardFor(edit.name), want = sizeFor(edit.name, edit.area);
      if (host.role !== "room") throw new EditError(`${host.name} is a passage or stair, so nothing can be built inside it.`);
      const front = host.setback > 0, alongX = front || host.w >= host.d;
      // Carve a slice off the end of the room that is furthest from its door.
      const door = m.openings.find((o) => o.levelId === host.levelId && o.kind !== "window" && (o.roomId === host.id || o.other === host.id));
      const lowEnd = (() => {
        const other = door && m.rooms.find((x) => x.id === (door.roomId === host.id ? door.other : door.roomId));
        const wall = other ? sharedWall(host, other) : null; if (!wall) return false;
        const mid = alongX ? (wall.x1 + wall.x2) / 2 : (wall.y1 + wall.y2) / 2, centre = alongX ? host.x + host.w / 2 : host.y + host.d / 2;
        return mid > centre;
      })();
      const len = alongX ? host.w : host.d, across = alongX ? host.d + host.setback : host.w, side = std?.side ?? 1.2;
      if (across < side - EPS) throw new EditError(`${host.name} is too narrow to fit ${edit.name.toLowerCase()} inside it.`);
      let slice = Math.max(want / across, side);
      const most = len * 0.45;
      if (slice > most + EPS) { if (most < side) throw new EditError(`${host.name} is too small to fit ${edit.name.toLowerCase()} inside it. Make ${host.name.toLowerCase()} bigger first.`); slice = most; warnings.push(`${edit.name} was made smaller (${round(slice * across, 1)} m²) so ${host.name.toLowerCase()} keeps most of its space.`); }
      slice = round(slice);
      if (len - slice < 1.2) throw new EditError(`${host.name} would be left too narrow. Make it bigger first.`);
      const toSouth = host.strip === "S";
      const frontY = host.setback > 0 && !toSouth ? host.y - host.setback : host.y;
      const sub: Room = { ...host, id: `R${m.nextId++}`, name: edit.name, category: edit.category ?? std?.category ?? "flexible", role: "room", spaceId: null, target: null, within: host.id, setback: 0, stepFree: host.stepFree, ...FRESH,
        ...(alongX ? { x: round(lowEnd ? host.x : host.x + host.w - slice), w: slice, y: round(frontY), d: round(host.d + host.setback) } : { y: round(lowEnd ? host.y : host.y + host.d - slice), d: slice, x: host.x, w: host.w }) };
      if (alongX) { host.w = round(host.w - slice); if (lowEnd) host.x = round(host.x + slice); } else { host.d = round(host.d - slice); if (lowEnd) host.y = round(host.y + slice); }
      m.rooms.push(sub);
      changes.push(`${edit.name} (${round(area(sub), 1)} m²) added inside ${host.name}. ${host.name} is now ${round(area(host), 1)} m².`);
      break;
    }
    case "moveWall": {
      const a = room(edit.roomId), b = room(edit.otherId);
      if (a.levelId !== b.levelId || a.strip !== b.strip) throw new EditError("Those two rooms are not side by side.");
      for (const r of [a, b]) if (!canResize(r, m)) throw new EditError(`${r.name} keeps its size because other floors or rooms depend on it.`);
      const cells = stripCells(m, a.levelId, a.strip), i = cells.findIndex((c) => c.includes(a)), j = cells.findIndex((c) => c.includes(b));
      if (Math.abs(i - j) !== 1) throw new EditError("Those two rooms are not side by side.");
      const lengths = cells.map((c) => cellSpan(c).length), by = round(edit.by, 2);
      if (Math.abs(by) < 0.01) throw new EditError("The wall did not move.");
      if (lengths[i] + by < MIN_ROOM) throw new EditError(`${a.name} cannot get that small. The smallest is ${MIN_ROOM} m.`);
      if (lengths[j] - by < MIN_ROOM) throw new EditError(`${b.name} cannot get that small. The smallest is ${MIN_ROOM} m.`);
      lengths[i] += by; lengths[j] -= by;
      relay(cells, lengths, cellSpan(cells[0]).start, lengths.reduce((x, y) => x + y, 0));
      changes.push(`The wall between ${a.name} and ${b.name} moved ${Math.abs(by).toFixed(2)} m towards ${(by > 0 ? b : a).name}.`);
      break;
    }
    case "moveRoom": {
      const a = room(edit.roomId), b = room(edit.nearId);
      if (a.levelId !== b.levelId) throw new EditError("Rooms can only be moved on the same floor.");
      const ra = rootOf(m.rooms, a), rb = rootOf(m.rooms, b);
      if (ra.id === rb.id) throw new EditError(`${a.name} and ${b.name} are already part of the same space.`);
      const cellOf = (r: Room) => stripCells(m, r.levelId, r.strip).find((c) => c.includes(r))!;
      if (cellOf(ra).some((r) => r.role !== "room") || ra.strip === "block") throw new EditError(`${a.name} is part of how people move through the building, so it stays where it is.`);
      if (rb.role === "corridor" || rb.role === "stair" || rb.role === "lift") throw new EditError(`Choose a room to put it next to, not ${b.name}.`);
      if (ra.strip === rb.strip) {
        const cells = stripCells(m, ra.levelId, ra.strip), mine = cells.find((c) => c.includes(ra))!, there = cells.find((c) => c.includes(rb))!;
        const lengths = new Map(cells.map((c) => [c, cellSpan(c).length])), from = cellSpan(cells[0]).start, total = cells.reduce((n, c) => n + cellSpan(c).length, 0);
        const rest = cells.filter((c) => c !== mine), at = rest.indexOf(there) + (edit.after ? 1 : 0), order = [...rest.slice(0, at), mine, ...rest.slice(at)];
        if (order.every((c, i) => c === cells[i])) throw new EditError(`${a.name} is already there.`);
        relay(order, order.map((c) => lengths.get(c)!), from, total);
        changes.push(`${ra.name} moved ${edit.after ? "after" : "before"} ${rb.name}.`);
        break;
      }
      if (ra.unit || cellOf(ra).length > 1 || isVertical(ra.strip) || isVertical(rb.strip) || ra.setback) throw new EditError(`${ra.name} can only move along its own side of the floor. Swap it with a room beside it instead.`);
      const from0 = stripCells(m, ra.levelId, ra.strip);
      if (from0.length < 2) throw new EditError(`${ra.name} is the only room on that side, so it cannot move.`);
      const want = area(ra), level = m.levels.find((l) => l.id === ra.levelId)!, targetCells = stripCells(m, rb.levelId, rb.strip), tSpan = targetCells.map(cellSpan);
      const across = targetCells[0].map(cell), d = Math.max(...across.map((r) => r.y + r.d)) - Math.min(...across.map((r) => r.y)), need = Math.max(MIN_ROOM, want / d), tTotal = tSpan.reduce((n, s) => n + s.length, 0);
      if (need > tTotal * 0.6) throw new EditError(`${ra.name} is too large to fit on that side of ${level.name.toLowerCase()}.`);
      // Take it out of its old side first, then place it into the new one.
      const keep = from0.filter((c) => !c.includes(ra)), fromStart = cellSpan(from0[0]).start, oldTotal = from0.reduce((n, c) => n + cellSpan(c).length, 0);
      m.rooms = m.rooms.filter((x) => x !== ra);
      relay(keep, keep.map((c) => cellSpan(c).length), fromStart, oldTotal);
      const tcells = stripCells(m, rb.levelId, rb.strip), tb = tcells.findIndex((c) => c.includes(rb));
      const lengths = tcells.map((c) => cellSpan(c).length), tStart = cellSpan(tcells[0]).start;
      const fresh: Room = { ...ra, strip: rb.strip, x: 0, w: need, y: Math.min(...tcells[0].map((r) => cell(r).y)), d: round(d), setback: 0, open: false, within: null, role: "room", unit: null } as Room;
      const at = tb + (edit.after ? 1 : 0);
      m.rooms.push(fresh); const order = [...tcells.slice(0, at), [fresh], ...tcells.slice(at)];
      const rest = lengths.reduce((a, b) => a + b, 0), shrink = (tTotal - need) / rest;
      relay(order, [...lengths.slice(0, at).map((l) => l * shrink), need, ...lengths.slice(at).map((l) => l * shrink)], tStart, tTotal);
      changes.push(`${ra.name} moved ${edit.after ? "after" : "before"} ${rb.name}. Its size changes a little to fit.`);
      break;
    }
    case "removeRoom": {
      const r0 = room(edit.roomId);
      if (r0.within) {
        const host = room(r0.within);
        if (m.rooms.some((x) => x.within === r0.id)) throw new EditError(`Remove the rooms inside ${r0.name} first.`);
        // Give the space back to the room it was carved from.
        const x1 = Math.min(host.x, r0.x), y1 = Math.min(host.y, r0.y), x2 = Math.max(host.x + host.w, r0.x + r0.w), y2 = Math.max(host.y + host.d, r0.y + r0.d);
        const gone = host.setback > 0 && r0.d > host.d ? area({ w: r0.w, d: host.d }) : area(r0);
        if (Math.abs((x2 - x1) * (y2 - y1) - area(host) - gone) > 0.05 && host.setback === 0) throw new EditError(`${r0.name} cannot be taken out cleanly. Change the design with a new layout instead.`);
        if (host.setback > 0 && r0.d > host.d) { host.x = round(x1); host.w = round(x2 - x1); } else { host.x = round(x1); host.y = round(y1); host.w = round(x2 - x1); host.d = round(y2 - y1); }
        m.rooms = m.rooms.filter((x) => x !== r0); changes.push(`${r0.name} removed. ${host.name} has its space back.`); break;
      }
      if (m.rooms.some((x) => x.within === r0.id)) throw new EditError(`Remove the rooms inside ${r0.name} first.`);      const r = r0;
      if (r.role !== "room") throw new EditError(`${r.name} is needed to move through the building, so it cannot be removed.`);
      if (r.unit) throw new EditError("Rooms inside a flat cannot be removed one at a time.");
      if (r.strip === "block") throw new EditError(`${r.name} forms its own part of the building. Change the brief to remove it.`);
      const cells = stripCells(m, r.levelId, r.strip);
      if (cells.length < 2) throw new EditError(`${r.name} is the only room on that side, so it cannot be removed.`);
      const from = cellSpan(cells[0]).start, total = cells.reduce((n, c) => n + cellSpan(c).length, 0), rest = cells.filter((c) => !c.includes(r));
      m.rooms = m.rooms.filter((x) => x !== r);
      relay(rest, rest.map((c) => cellSpan(c).length), from, total);
      changes.push(`${r.name} removed. Its space is shared by the rooms beside it.`);
      break;
    }
    case "setOpening": {
      const o = m.openings.find((x) => x.id === edit.openingId);
      if (!o) throw new EditError("That door or window no longer exists.");
      const what = `${o.kind === "window" ? "Window" : "Door"} in ${room(o.roomId).name}`, was = { ...o }, said: string[] = [];
      for (const [k, word] of [["width", "wide"], ["height", "high"], ["sill", "above the floor"]] as const) { const v = edit[k]; if (v !== undefined && Math.abs(v - o[k]) > 0.004) { said.push(`${o[k].toFixed(2)} m to ${v.toFixed(2)} m ${word}`); o[k] = round(v); } }
      if (edit.at !== undefined && Math.abs(edit.at - o.at) > 1e-4) { o.at = edit.at; said.push("moved along its wall"); }
      if (edit.style && edit.style !== o.style) { o.style = edit.style; said.push(`type is now "${OPENING_STYLES[edit.style].toLowerCase()}"`); }
      // A plain width change keeps the old lenient rule: the drawing trims it to its wall.
      if (edit.height !== undefined || edit.sill !== undefined || edit.at !== undefined) checkOpening(m, o);
      if (JSON.stringify(was) !== JSON.stringify(o) && !(said.length === 1 && edit.width !== undefined && edit.at === undefined && edit.style === undefined)) o.fixed = true;
      changes.push(`${what}: ${said.join(", ") || "no change"}.`); refresh = false; break;
    }
    case "addOpening": {
      const r = room(edit.roomId), level = m.levels.find((l) => l.id === r.levelId)!, ix = indexModel(m), outside = edit.other.startsWith("out:") || edit.other === "court", other = outside ? null : room(edit.other);
      if (edit.kind === "window" && !outside) throw new EditError("Windows go in outside walls.");
      if (edit.kind === "window" && level.index < 0) throw new EditError("There is no daylight below ground, so a basement cannot have a window here.");
      const wall = edit.other === "court" ? courtWall(r, m.courtyard) : outside ? (FACES.includes(edit.other.slice(4) as Face) ? outsideWall(r, level, edit.other.slice(4) as Face) : null) : other && other.levelId === r.levelId ? sharedWall(r, other) : null;
      if (!wall) throw new EditError(outside ? `${r.name} has no outside wall on that side.` : `${r.name} and ${other?.name} do not share a wall.`);
      const len = segmentLength(wall), window = edit.kind === "window", width = round(edit.width ?? Math.min(window ? 1.5 : edit.kind === "passage" ? 1.6 : 0.9, len - 0.12), 2); if (width < 0.5) throw new EditError("That wall is too short for a door or window.");
      const height = Math.min(edit.height ?? (window ? 1.4 : 2.1), level.height - 0.15 - (edit.sill ?? (window ? 0.9 : 0)));
      const base: Opening = { id: `O${m.nextId++}`, levelId: r.levelId, kind: edit.kind, roomId: r.id, other: edit.other, at: edit.at ?? 0.5, width, height: round(height), sill: edit.sill ?? (window ? 0.9 : 0), style: edit.style ?? "auto", fixed: true };
      m.openings.push(base);
      // Without a stated place, use the first gap along the wall.
      const tries = edit.at !== undefined ? [edit.at] : Array.from({ length: 21 }, (_, i) => 0.5 + (i % 2 ? -1 : 1) * Math.ceil(i / 2) * 0.05); let last: unknown;
      const ok = tries.some((at) => { base.at = at; try { checkOpening(m, base); return true; } catch (e) { last = e; return false; } }); if (!ok) throw last;
      void ix; changes.push(`${window ? "Window" : edit.kind === "door" ? "Door" : "Open passage"} added to ${r.name}, ${width.toFixed(2)} m wide.`); refresh = false; break;
    }
    case "setRoomSize": {
      const r = room(edit.roomId), name = r.name; let cur = m;
      for (const k of ["w", "d"] as const) {
        const want = edit[k]; if (want === undefined) continue;
        const now = cur.rooms.find((x) => x.id === r.id)!; if (Math.abs(now[k] - want) < 0.005) continue;
        const along = isVertical(now.strip) ? "d" : "w";
        if (k === along && canResize(now, cur)) { try { const got = applyEdit(cur, { type: "resizeRoom", roomId: r.id, length: want }), n = got.model.rooms.find((x) => x.id === r.id)!; if (Math.abs(n[k] - want) < 0.02) { cur = got.model; continue; } } catch (e) { if (!(e instanceof EditError)) throw e; } }
        const next = structuredClone(cur), t = next.rooms.find((x) => x.id === r.id)!, axis = k === "w" ? "x" : "y", from = t[axis];
        remap(next, axis, bend(from, from + t[k], want - t[k])); cur = next;
      }
      // Furniture is carried once, at the end, from where it stood before the whole edit.
      cur.furniture = structuredClone(source.furniture); checkSizes(source, cur); Object.assign(m, cur);
      const done = m.rooms.find((x) => x.id === edit.roomId)!; changes.push(`${name} is now ${done.w.toFixed(2)} × ${done.d.toFixed(2)} m.`); break;
    }
    case "shiftWall": {
      const a = room(edit.roomId), b = room(edit.otherId), s = a.levelId === b.levelId ? sharedWall(cell(a), cell(b)) : null; if (!s) throw new EditError("Those two rooms do not share a wall.");
      const axis = Math.abs(s.x1 - s.x2) < EPS ? "x" : "y", size = axis === "x" ? "w" : "d", [p, q] = [cell(a), cell(b)].sort((u, v) => u[axis] - v[axis]), lo = p[axis], at = lo + p[size], hi = q[axis] + q[size], by = edit.by;
      if (Math.abs(by) < 0.01) throw new EditError("The wall did not move.");
      if (at + by <= lo + 0.9 || at + by >= hi - 0.9) throw new EditError("There is not enough space to move that wall so far.");
      remap(m, axis, (v) => (v <= lo || v >= hi ? v : v <= at ? lo + ((v - lo) * (at + by - lo)) / (at - lo) : at + by + ((v - at) * (hi - at - by)) / (hi - at)));
      checkSizes(source, m); changes.push(`The wall between ${a.name} and ${b.name} moved ${Math.abs(by).toFixed(2)} m. Walls in line with it moved too, on every floor.`); break;
    }
    case "resizeBuilding": {
      const ground = m.levels.reduce((x, y) => (y.width > x.width ? y : x));
      for (const [axis, want] of [["x", edit.width], ["y", edit.depth]] as const) {
        const total = axis === "x" ? ground.width : ground.depth, size = axis === "x" ? "w" : "d"; if (want === undefined || Math.abs(want - total) < 0.005) continue;
        const across = (r: Room) => (axis === "x" ? r.w < r.d : r.d < r.w);
        const stiff = m.rooms.filter((r) => r.role === "stair" || r.role === "lift" || (r.role === "corridor" && across(r))).map((r) => [r[axis], r[axis] + r[size]] as [number, number]).sort((a, b) => a[0] - b[0]), bands: [number, number][] = [];
        for (const b of stiff) { const last = bands.at(-1); if (last && b[0] <= last[1] + EPS) last[1] = Math.max(last[1], b[1]); else bands.push([...b]); }
        const fixed = bands.reduce((n, b) => n + b[1] - b[0], 0), k = (want - fixed) / (total - fixed);
        if (total - fixed < total * 0.2 || k < 0.35) throw new EditError(`The building cannot be ${want.toFixed(2)} m ${axis === "x" ? "wide" : "deep"}. Its stairs and corridors already take ${fixed.toFixed(2)} m.`);
        remap(m, axis, (v) => { if (v < 0) return v; if (v > total) return v + want - total; let hard = 0; for (const [a, b] of bands) hard += Math.max(0, Math.min(v, b) - a); return hard + (v - hard) * k; });
        changes.push(`The building is now ${want.toFixed(2)} m ${axis === "x" ? "wide" : "deep"} (it was ${total.toFixed(2)} m).`);
      }
      checkSizes(source, m); break;
    }
    case "moveFace": {
      const f = edit.face, axis = f === "E" || f === "W" ? "x" : "y", size = axis === "x" ? "w" : "d", low = f === "N" || f === "W", total = axis === "x" ? Math.max(...m.levels.map((l) => l.width)) : Math.max(...m.levels.map((l) => l.depth)), by = edit.by;
      if (Math.abs(by) < 0.01) throw new EditError("The wall did not move."); if (total + by > 200) throw new EditError("Buildings can be up to 200 m long.");
      const touching = m.rooms.map((r) => cell(r)).filter((c) => (low ? c[axis] < EPS : c[axis] + c[size] > total - EPS)), band = Math.min(...touching.map((c) => c[size])); if (band + by < 1) throw new EditError(`That wall can move in by ${Math.max(0, band - 1).toFixed(2)} m at most.`);
      remap(m, axis, low ? (v) => (v < 0 ? v : bend(0, band, by)(v)) : bend(total - band, total, by));
      checkSizes(source, m); changes.push(`The ${{ N: "back", S: "front", E: "right", W: "left" }[f]} wall moved ${by > 0 ? "out" : "in"} by ${Math.abs(by).toFixed(2)} m. The building is ${(total + by).toFixed(2)} m ${axis === "x" ? "wide" : "deep"}.`); break;
    }
    case "setRecess": {
      const r = room(edit.roomId); if (!canRecess(m, r)) throw new EditError(`${r.name} has no outside wall at the front or back that can step in.`);
      recessTo(r, edit.depth, edit.open); changes.push(edit.depth ? `The outside wall of ${r.name} steps in by ${edit.depth.toFixed(2)} m${edit.open ? ", leaving an open notch" : ", leaving a covered space"}.` : `The outside wall of ${r.name} is flush again.`); break;
    }
    case "setShape": {
      let deepest = 0;
      for (const l of m.levels.filter((l) => l.index >= 0)) {
        const row = m.rooms.filter((r) => r.levelId === l.id && recessSide(r) === edit.side && canRecess(m, r)).sort((a, b) => a.x - b.x);
        for (const r of row) {
          const t = (r.x + r.w / 2) / l.width, part = edit.shape === "L" ? Number(t > 0.55) : edit.shape === "U" ? Number(t > 0.3 && t < 0.7) : edit.shape === "T" ? Number(t < 0.3 || t > 0.7) : edit.shape === "stepped" ? (t < 0.34 ? 0 : t < 0.67 ? 0.5 : 1) : 0;
          const depth = Math.min(round(edit.depth * part, 1), Math.max(0, Math.floor((cell(r).d - 2.4) * 10) / 10));
          // A front door keeps the porch it has when its part of the wall stays put.
          if (!depth && r.role === "entrance") continue;
          recessTo(r, depth, true); deepest = Math.max(deepest, depth);
        }
      }
      if (edit.shape !== "straight" && !deepest) throw new EditError("The rooms on that side are not deep enough to step the wall. Make the building deeper first.");
      changes.push(edit.shape === "straight" ? `The ${edit.side === "S" ? "front" : "back"} wall is straight.` : `The ${edit.side === "S" ? "front" : "back"} has a${edit.shape === "L" ? "n" : ""} ${edit.shape === "stepped" ? "stepped" : `${edit.shape}-shaped`} outline, up to ${deepest.toFixed(1)} m deep.`);
      if (edit.shape !== "straight" && m.roof !== "flat") warnings.push("A pitched roof still covers the whole outline. Choose a flat roof to open the notch to the sky."); break;
    }
    case "setRoomUse": { const r = room(edit.roomId); if (r.role !== "room") throw new EditError(`${r.name} is needed to move through the building.`); if (r.furnished === "auto") m.furniture = m.furniture.filter((i) => i.roomId !== r.id); r.category = edit.category; changes.push(`${r.name} is now used as ${edit.category} space.`); break; }
    case "addItem": {
      const r = room(edit.roomId), spec = CATALOG[edit.kind]; if (r.role === "stair" || r.role === "lift") throw new EditError(`${r.name} must stay clear.`);
      ownFurniture(m, r); if (m.furniture.filter((i) => i.roomId === r.id).length >= 250) throw new EditError("This room already has 250 pieces.");
      const size = { w: edit.w ?? spec.w, d: edit.d ?? spec.d, h: edit.h ?? spec.h }; let spot: { x: number; y: number; rot: Item["rot"] } | null = edit.x !== undefined && edit.y !== undefined ? { x: edit.x, y: edit.y, rot: edit.rot ?? 0 } : null;
      if (!spot) { const ix = indexModel(m); spot = findPlace(r, edit.kind, size, m.furniture.filter((i) => i.roomId === r.id), doorZones(m, ix, ix.levels.get(r.levelId)!).get(r.id) ?? []); if (!spot) throw new EditError(`There is no free space for ${spec.name.toLowerCase()} in ${r.name}. Move or remove something first.`); }
      const item: Item = { id: `F${m.nextId++}`, roomId: r.id, kind: edit.kind, ...size, ...spot, color: edit.color ?? spec.color }; fitItem(m, item, r); m.furniture.push(item);
      changes.push(`${spec.name} added to ${r.name}.`); refresh = false; break;
    }
    case "setItem": case "removeItem": {
      if (isAuto(edit.itemId)) { const r = m.rooms.find((x) => x.id === edit.itemId.split(".")[0]); if (r) ownFurniture(m, r); }
      const i = m.furniture.find((x) => x.id === edit.itemId); if (!i) throw new EditError("That piece is no longer there.");
      const name = CATALOG[i.kind].name, r0 = room(i.roomId); refresh = false;
      if (edit.type === "removeItem") { m.furniture = m.furniture.filter((x) => x !== i); changes.push(`${name} removed from ${r0.name}.`); break; }
      const { x = i.x, y = i.y } = edit; Object.assign(i, { x, y, rot: edit.rot ?? i.rot, color: edit.color ?? i.color, w: edit.w ?? i.w, d: edit.d ?? i.d, h: edit.h ?? i.h });
      const inRoom = m.rooms.find((r) => r.levelId === r0.levelId && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.d) ?? r0; if (inRoom.role === "stair" || inRoom.role === "lift") throw new EditError(`${inRoom.name} must stay clear.`);
      if (inRoom !== r0) ownFurniture(m, inRoom); fitItem(m, i, inRoom);
      changes.push(inRoom !== r0 ? `${name} moved from ${r0.name} to ${inRoom.name}.` : `${name} in ${r0.name} changed.`); break;
    }
    case "furnishRoom": { const r = room(edit.roomId); m.furniture = m.furniture.filter((i) => i.roomId !== r.id); r.furnished = edit.mode === "suggest" ? "auto" : "custom"; changes.push(edit.mode === "suggest" ? `${r.name} has the suggested furniture.` : `${r.name} is empty.`); refresh = false; break; }
    case "setFinish": {
      const r = room(edit.roomId), list = m.rooms.filter((x) => x === r || (edit.scope !== "room" && x.role !== "stair" && x.role !== "lift" && (x.category === "wet") === (r.category === "wet") && (edit.scope === "building" || x.levelId === r.levelId)));
      if (edit.finish && !(edit.surface === "floor" ? (FLOOR_IDS as string[]) : (WALL_IDS as string[])).includes(edit.finish)) throw new EditError(`${FINISHES[edit.finish].name} is not a ${edit.surface} finish.`);
      for (const x of list) { if (edit.surface === "floor") x.floor = edit.finish as Room["floor"]; else x.wall = edit.finish as Room["wall"]; }
      changes.push(`${edit.surface === "floor" ? "Floor" : "Walls"} in ${list.length > 1 ? `${list.length} rooms` : r.name}: ${edit.finish ? FINISHES[edit.finish].name.toLowerCase() : "the finish of the style"}.`); refresh = false; break;
    }
    case "setStyle": { const st = STYLES[edit.style]; m.style = edit.style; m.outsideFinish = {}; m.pitch = null; m.roof = st.roof; changes.push(`Style changed to ${st.name}. The roof is ${st.roof === "flat" ? "flat" : st.roof === "hip" ? "pitched on four sides" : "pitched on two sides"}.`); refresh = false; break; }
    case "setOutside": { const f = PART_FINISHES[edit.part][edit.finish]; if (!f) throw new EditError("Choose a finish from the list."); m.outsideFinish = { ...m.outsideFinish, [edit.part]: edit.finish }; if (!m.style) m.style = m.roof === "hip" ? "tropical" : m.roof === "gable" ? "nordic" : "contemporary"; changes.push(`${OUTSIDE_PARTS[edit.part]}: ${f.name.toLowerCase()}.`); refresh = false; break; }
    case "setPitch": { if (m.roof === "flat") throw new EditError("A flat roof has no slope. Choose a pitched roof first."); m.pitch = round(edit.pitch); changes.push(`Roof slope is now ${Math.round((Math.atan(edit.pitch) * 180) / Math.PI)} degrees.`); refresh = false; break; }
    case "removeOpening": {
      const o = m.openings.find((x) => x.id === edit.openingId);
      if (!o) throw new EditError("That door or window no longer exists.");
      const gone = o.kind === "window" ? null : new Set(unreachableRooms(m).map((r) => r.id)); m.openings = m.openings.filter((x) => x !== o);
      if (gone) { const cut = unreachableRooms(m).find((r) => !gone.has(r.id)); if (cut) throw new EditError(`${cut.name} could not be reached without that door. Add another door first.`); }
      changes.push(`${o.kind === "window" ? "Window" : "Door"} removed from ${room(o.roomId).name}.`); refresh = false; break;
    }
    case "addFloor": {
      const top = m.levels.reduce((a, b) => (b.index > a.index ? b : a));
      if (top.index < 0 || top.index + 1 >= 40) throw new EditError("This is the highest building the app can draw.");
      if (!m.rooms.some((r) => r.levelId === top.id && r.role === "stair")) throw new EditError("A one-storey design has no stair yet. Change the number of storeys in the brief instead.");
      const level = { ...top, id: `L${top.index + 1}`, index: top.index + 1, name: floorName(top.index + 1), elevation: round(top.elevation + top.height) };
      m.levels.push(level);
      const units = new Map<string, string>(), copies = new Map<string, string>();
      for (const r of source.rooms.filter((x) => x.levelId === top.id)) copies.set(r.id, `R${m.nextId++}`);
      for (const r of source.rooms.filter((x) => x.levelId === top.id)) {
        if (r.unit && !units.has(r.unit)) units.set(r.unit, `U${m.nextId++}`);
        m.rooms.push({ ...r, id: copies.get(r.id)!, levelId: level.id, spaceId: null, within: r.within ? copies.get(r.within) ?? null : null, unit: r.unit ? units.get(r.unit)! : null, ...(r.role === "entrance" ? { role: "room" as const, name: "Landing" } : {}) });
      }
      for (const i of source.furniture) { const to = copies.get(i.roomId); if (to) m.furniture.push({ ...i, id: `F${m.nextId++}`, roomId: to }); }
      changes.push(`${level.name} added as a copy of ${top.name}.`); break;
    }
    case "removeFloor": {
      const top = m.levels.reduce((a, b) => (b.index > a.index ? b : a));
      if (top.index < 1) throw new EditError("The ground floor cannot be removed.");
      const n = m.rooms.filter((r) => r.levelId === top.id && r.role === "room").length;
      m.levels = m.levels.filter((l) => l !== top); m.rooms = m.rooms.filter((r) => r.levelId !== top.id); m.openings = m.openings.filter((o) => o.levelId !== top.id);
      changes.push(`${top.name} and its ${n} rooms removed.`); break;
    }
    case "setRoof": changes.push(`Roof changed from ${m.roof} to ${edit.roof}.`); m.roof = edit.roof; refresh = false; break;
    case "setFloorHeight": {
      const l = m.levels.find((x) => x.id === edit.levelId);
      if (!l) throw new EditError("That floor no longer exists.");
      changes.push(`${l.name} height: ${l.height.toFixed(2)} m to ${edit.height.toFixed(2)} m.`);
      l.height = edit.height;
      const sorted = [...m.levels].sort((a, b) => a.index - b.index);
      let z = 0; for (const x of sorted.filter((x) => x.index >= 0)) { x.elevation = round(z); z += x.height; }
      z = 0; for (const x of sorted.filter((x) => x.index < 0).reverse()) { z -= x.height; x.elevation = round(z); }
      for (const o of m.openings) if (o.levelId === l.id) o.height = Math.min(o.height, round(edit.height - o.sill - 0.2));
      refresh = false; break;
    }
  }
  if (refresh) { refreshOpenings(m, auto); carryFurniture(source, m, warnings); }
  const sized: string[] = [];
  for (const r of m.rooms) {
    const a0 = before.get(r.id), a1 = area(r);
    if (a0 !== undefined && Math.abs(a0 - a1) > 0.05) {
      sized.push(`${r.name}: ${a0.toFixed(1)} m² to ${a1.toFixed(1)} m²`);
      if (r.target && a1 < r.target * 0.9) warnings.push(`${r.name} is now smaller than the ${r.target} m² in your brief.`);
    }
  }
  changes.push(...(sized.length > 8 ? [...sized.slice(0, 8), `and ${sized.length - 8} more rooms change size`] : sized));
  if (!refresh) return { model: m, changes, warnings };
  if (["setRecess", "setShape", "shiftWall", "moveFace", "resizeBuilding", "setRoomSize"].includes(edit.type)) { const was = new Set(unreachableRooms(source).map((r) => r.id)), cut = unreachableRooms(m).find((r) => !was.has(r.id)); if (cut) throw new EditError(`${cut.name} could not be reached after that change.`); }
  const problems = geometryProblems(m);
  if (problems.length) throw new EditError(`That change would break the plan: ${problems[0]}`);
  return { model: m, changes, warnings };
}

/** Finds rooms that overlap, fall outside their floor, or leave gaps. */
export function geometryProblems(m: BuildingModel): string[] {
  const out: string[] = [], ix = indexModel(m);
  for (const level of m.levels) {
    const rooms = ix.byLevel.get(level.id)!;
    const court = m.courtyard ? area(m.courtyard) : 0;
    const cells = rooms.map(cell), total = cells.reduce((n, r) => n + area(r), 0), plate = level.width * level.depth - court;
    if (Math.abs(total - plate) > Math.max(0.1, plate * 0.002)) out.push(`${level.name}: rooms cover ${total.toFixed(1)} m² of ${plate.toFixed(1)} m².`);
    for (const [i, a] of cells.entries()) {
      if (a.x < -EPS || a.y < -EPS || a.x + a.w > level.width + 0.02 || a.y + a.d > level.depth + 0.02) out.push(`${rooms[i].name} is outside ${level.name}.`);
      for (const [j, b] of cells.entries()) {
        if (j <= i) continue;
        const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), oy = Math.min(a.y + a.d, b.y + b.d) - Math.max(a.y, b.y);
        if (ox > 0.02 && oy > 0.02) out.push(`${rooms[i].name} overlaps ${rooms[j].name}.`);
      }
    }
  }
  return out;
}

/** Rooms that cannot be reached on foot from the entrance through doors, stairs or lifts. */
export function unreachableRooms(m: BuildingModel): Room[] {
  const ix = indexModel(m), links = new Map<string, string[]>();
  const link = (a: string, b: string) => { links.set(a, [...(links.get(a) ?? []), b]); links.set(b, [...(links.get(b) ?? []), a]); };
  for (const o of m.openings) if (o.kind !== "window" && ix.rooms.has(o.other)) { const a = ix.rooms.get(o.roomId), b = ix.rooms.get(o.other); if (a && b && sharedWall(a, b)) link(a.id, b.id); }
  const byShaft = new Map<string, Room[]>();
  for (const r of m.rooms) if (r.role === "stair") byShaft.set(`${r.x}:${r.y}`, [...(byShaft.get(`${r.x}:${r.y}`) ?? []), r]);
  for (const shaft of byShaft.values()) for (let i = 1; i < shaft.length; i++) link(shaft[i - 1].id, shaft[i].id);
  const seen = new Set<string>(), queue = m.rooms.filter((r) => r.role === "entrance").map((r) => r.id);
  while (queue.length) { const x = queue.pop()!; if (seen.has(x)) continue; seen.add(x); queue.push(...(links.get(x) ?? [])); }
  return m.rooms.filter((r) => !seen.has(r.id));
}

/** The space taken by a room together with everything that moves with it: the rest of its flat, or the rooms carved out of it. */
export function cellBox(m: BuildingModel, r: Room) {
  const mine = stripCells(m, r.levelId, r.strip).find((c) => c.includes(r)) ?? [r];
  const x = Math.min(...mine.map((q) => q.x)), y = Math.min(...mine.map((q) => q.y));
  return { x, y, w: Math.max(...mine.map((q) => q.x + q.w)) - x, d: Math.max(...mine.map((q) => q.y + q.d)) - y };
}
/** The walls on either side of a room that can be dragged, with the rooms they separate. */
export function movableWalls(m: BuildingModel, r: Room): { roomId: string; otherId: string; vertical: boolean; at: number; from: number; to: number }[] {
  if (!canResize(r, m)) return [];
  const cells = stripCells(m, r.levelId, r.strip), i = cells.findIndex((c) => c.includes(r)), vertical = isVertical(r.strip), out: ReturnType<typeof movableWalls> = [];
  for (const [k, end] of [[i - 1, false], [i + 1, true]] as const) {
    const n = cells[k]?.[0]; if (!n || !canResize(n, m)) continue;
    const mine = cellSpan(cells[i]), at = end ? mine.start + mine.length : mine.start, box = cellBox(m, r);
    // The pair is always given low side first, so a positive move pushes the wall towards the higher side.
    out.push({ roomId: end ? r.id : n.id, otherId: end ? n.id : r.id, vertical, at, from: vertical ? box.x : box.y, to: vertical ? box.x + box.w : box.y + box.d });
  }
  return out;
}