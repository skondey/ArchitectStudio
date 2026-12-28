// Edits to a building model. Each edit is a pure function: it returns a new
// model plus a plain list of what changed, so the app can show a preview first.
import { z } from "zod";
import { area, EPS, indexModel, round, sharedWall } from "./geometry";
import { autoOpenings, floorName } from "./generate";
import { SPACE_CATEGORIES, type BuildingModel, type Room } from "./schema";

const id = z.string().min(1).max(60);
export const editSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("renameRoom"), roomId: id, name: z.string().trim().min(1).max(60) }),
  z.object({ type: z.literal("resizeRoom"), roomId: id, length: z.number().min(1).max(200) }),
  z.object({ type: z.literal("swapRooms"), roomId: id, otherId: id }),
  z.object({ type: z.literal("addRoom"), levelId: id, name: z.string().trim().min(1).max(60), category: z.enum(SPACE_CATEGORIES), area: z.number().min(2).max(2000) }),
  z.object({ type: z.literal("removeRoom"), roomId: id }),
  z.object({ type: z.literal("setOpening"), openingId: id, width: z.number().min(0.5).max(12) }),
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
export const canResize = (r: Room) => r.role !== "corridor" && r.role !== "stair" && r.role !== "lift" && r.strip !== "block" && !r.unit;

/** Rooms in one strip of one floor, in order. A flat counts as one block. */
function stripCells(m: BuildingModel, levelId: string, strip: string): Room[][] {
  const cells = new Map<string, Room[]>();
  for (const r of m.rooms) if (r.levelId === levelId && r.strip === strip) cells.set(r.unit ?? r.id, [...(cells.get(r.unit ?? r.id) ?? []), r]);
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

/** Keeps the width of doors and windows the user already has; adds any that are now missing. */
function refreshOpenings(m: BuildingModel, removed: Set<string>) {
  const ix = indexModel(m), old = new Map(m.openings.map((o) => [o.id, o]));
  m.openings = autoOpenings(m).filter((o) => !removed.has(o.id)).map((o) => {
    const o0 = old.get(o.id);
    return o0 ? { ...o, width: o0.width } : o;
  }).filter((o) => ix.rooms.has(o.roomId));
}

export function applyEdit(source: BuildingModel, edit: Edit): EditResult {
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
      if (!canResize(r)) throw new EditError(`${r.name} keeps its size because other floors or rooms depend on it.`);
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
      if (a.levelId !== b.levelId || a.strip !== b.strip || !canResize(a) || !canResize(b)) throw new EditError("These two rooms cannot trade places. Choose rooms on the same side of the same floor.");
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
      const strips = [...new Set(m.rooms.filter((r) => r.levelId === level.id && !["core", "corridor", "block"].includes(r.strip)).map((r) => r.strip))];
      const options = strips.map((s) => { const cells = stripCells(m, level.id, s); const total = cells.reduce((n, c) => n + cellSpan(c).length, 0); const depth = area(cells[0][0]) / roomLength(cells[0][0]); const d = cells[0].length > 1 ? cells[0].reduce((n, r) => n + area(r), 0) / cellSpan(cells[0]).length : depth; return { s, cells, total, d, need: Math.max(MIN_ROOM, edit.area / d) }; })
        .sort((p, q) => p.need / p.total - q.need / q.total);
      const o = options[0];
      if (!o || o.need > o.total * 0.6) throw new EditError("That room is too large for this floor. Add a floor, or choose a smaller size.");
      const first = o.cells[0][0], cell0 = cellSpan(o.cells[0]);
      const cross = isVertical(o.s) ? { x: Math.min(...o.cells[0].map((r) => r.x)), w: o.d } : { y: Math.min(...o.cells[0].map((r) => r.y)), d: o.d };
      const fresh: Room = { ...first, ...(isVertical(o.s) ? { y: 0, d: o.need } : { x: 0, w: o.need }), ...cross, id: `R${m.nextId++}`, name: edit.name, category: edit.category, role: "room", stepFree: false, spaceId: null, target: edit.area, unit: null } as Room;
      m.rooms.push(fresh);
      const cells = [...o.cells, [fresh]];
      relay(cells, [...o.cells.map((c) => cellSpan(c).length), o.need], cell0.start, o.total);
      changes.push(`${edit.name} added to ${level.name}. The other rooms on that side get narrower to make space.`);
      break;
    }
    case "removeRoom": {
      const r = room(edit.roomId);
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
      changes.push(`${o.kind === "window" ? "Window" : "Door"} in ${room(o.roomId).name}: ${o.width.toFixed(2)} m to ${edit.width.toFixed(2)} m wide.`);
      o.width = edit.width; refresh = false; break;
    }
    case "removeOpening": {
      const o = m.openings.find((x) => x.id === edit.openingId);
      if (!o) throw new EditError("That door or window no longer exists.");
      if (o.kind !== "window") throw new EditError("Doors stay in place so every room can be reached.");
      m.openings = m.openings.filter((x) => x !== o); changes.push(`Window removed from ${room(o.roomId).name}.`); refresh = false; break;
    }
    case "addFloor": {
      const top = m.levels.reduce((a, b) => (b.index > a.index ? b : a));
      if (top.index < 0 || top.index + 1 >= 40) throw new EditError("This is the highest building the app can draw.");
      if (!m.rooms.some((r) => r.levelId === top.id && r.role === "stair")) throw new EditError("A one-storey design has no stair yet. Change the number of storeys in the brief instead.");
      const level = { ...top, id: `L${top.index + 1}`, index: top.index + 1, name: floorName(top.index + 1), elevation: round(top.elevation + top.height) };
      m.levels.push(level);
      const units = new Map<string, string>();
      for (const r of source.rooms.filter((x) => x.levelId === top.id)) {
        if (r.unit && !units.has(r.unit)) units.set(r.unit, `U${m.nextId++}`);
        m.rooms.push({ ...r, id: `R${m.nextId++}`, levelId: level.id, spaceId: null, unit: r.unit ? units.get(r.unit)! : null, ...(r.role === "entrance" ? { role: "room" as const, name: "Landing" } : {}) });
      }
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
  if (refresh) refreshOpenings(m, auto);
  const sized: string[] = [];
  for (const r of m.rooms) {
    const a0 = before.get(r.id), a1 = area(r);
    if (a0 !== undefined && Math.abs(a0 - a1) > 0.05) {
      sized.push(`${r.name}: ${a0.toFixed(1)} m² to ${a1.toFixed(1)} m²`);
      if (r.target && a1 < r.target * 0.9) warnings.push(`${r.name} is now smaller than the ${r.target} m² in your brief.`);
    }
  }
  changes.push(...(sized.length > 8 ? [...sized.slice(0, 8), `and ${sized.length - 8} more rooms change size`] : sized));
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
    const total = rooms.reduce((n, r) => n + area(r), 0), plate = level.width * level.depth - court;
    if (Math.abs(total - plate) > Math.max(0.1, plate * 0.002)) out.push(`${level.name}: rooms cover ${total.toFixed(1)} m² of ${plate.toFixed(1)} m².`);
    for (const [i, a] of rooms.entries()) {
      if (a.x < -EPS || a.y < -EPS || a.x + a.w > level.width + 0.02 || a.y + a.d > level.depth + 0.02) out.push(`${a.name} is outside ${level.name}.`);
      for (const b of rooms.slice(i + 1)) {
        const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), oy = Math.min(a.y + a.d, b.y + b.d) - Math.max(a.y, b.y);
        if (ox > 0.02 && oy > 0.02) out.push(`${a.name} overlaps ${b.name}.`);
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
