// Concept layouts for plumbing and electrical services, worked out from the
// rooms, doors and floors. Fixtures and points go where people usually expect
// them, stacks and risers line up from floor to floor, and routes follow
// straight runs. The sizes of pipes and cables, the circuit design and every
// rule of the local code are for the engineers to set. Nothing here is a design.
import { area, isHorizontal, openingSegment, round, segmentLength, type ModelIndex } from "@/model/geometry";
import { hotClimate } from "@/model/regions";
import type { BuildingModel, Item, Room, Site } from "@/model/schema";

export type Pt = [number, number];
export type FixtureKind = "WC" | "Basin" | "Shower" | "Bath" | "Sink" | "Washer";
/** Typical drainage load values used to count fixtures. They are not taken from a plumbing code. */
export const FIXTURE_UNITS: Record<FixtureKind, number> = { WC: 4, Basin: 1, Shower: 2, Bath: 2, Sink: 2, Washer: 2 };
const HOT: Record<FixtureKind, boolean> = { WC: false, Basin: true, Shower: true, Bath: true, Sink: true, Washer: false };

/** Length of each fixture along the wall it stands against, in metres. */
export const WIDTH: Record<FixtureKind, number> = { WC: 0.5, Basin: 0.5, Shower: 0.9, Bath: 1.7, Sink: 0.75, Washer: 0.65 };
export interface Fixture { id: string; levelId: string; roomId: string; kind: FixtureKind; x: number; y: number; alongX: boolean; side: 1 | -1 }
export interface Stack { id: string; x: number; y: number }
export interface Pipe { levelId: string; kind: "cold" | "hot" | "drain" | "main" | "sewer"; pts: Pt[] }
export interface Plumbing {
  fixtures: Fixture[]; stacks: Stack[]; pipes: Pipe[]; heaters: { levelId: string; x: number; y: number }[]; risers: Stack[];
  meter: Pt | null; manhole: Pt | null; totals: { fixtures: Partial<Record<FixtureKind, number>>; units: number; cold: number; hot: number; drain: number }; notes: string[];
}
const length = (p: Pt[]) => p.slice(1).reduce((n, q, i) => n + Math.abs(q[0] - p[i][0]) + Math.abs(q[1] - p[i][1]), 0);

/** Which fixtures a room usually has, from its use and its name. */
export function fixturesFor(r: Room, items: readonly Pick<Item, "roomId" | "kind">[] = []): FixtureKind[] {
  const own = fixturesIn(r);
  // A vanity unit placed in a room brings its own basin.
  return items.some((i) => i.roomId === r.id && i.kind === "vanity") ? [...own, "Basin"] : own;
}
function fixturesIn(r: Room): FixtureKind[] {
  const n = r.name.toLowerCase(), a = area(r);
  if (r.category === "wet") {
    if (/half|powder|cloak|toilet|wc|lavatory/.test(n) && a < 8) return ["WC", "Basin"];
    if (a > 12) { const k = Math.max(2, Math.round(a / 2.6)); return [...Array<FixtureKind>(k).fill("WC"), ...Array<FixtureKind>(k).fill("Basin")]; }
    if (/makeup|vanity/.test(n)) return ["Basin"];
    return a >= 5.5 && !/en-?suite/.test(n) ? ["WC", "Basin", "Bath"] : a >= 3.2 ? ["WC", "Basin", "Shower"] : ["WC", "Basin"];
  }
  if (r.category === "kitchen") return ["Sink"];
  if (r.category === "service" && /laundry|utility/.test(n)) return ["Washer", "Sink"];
  if (r.category === "flexible" && /makeup|vanity/.test(n)) return ["Basin"];
  return [];
}

export function designPlumbing(m: BuildingModel, ix: ModelIndex): Plumbing {
  const out: Plumbing = { fixtures: [], stacks: [], pipes: [], heaters: [], risers: [], meter: null, manhole: null, totals: { fixtures: {}, units: 0, cold: 0, hot: 0, drain: 0 }, notes: [] };
  const levels = [...m.levels].filter((l) => l.index >= 0).sort((a, b) => a.index - b.index);
  const inset = (r: Room, x: number, y: number): Pt => [Math.min(r.x + r.w - 0.3, Math.max(r.x + 0.3, x)), Math.min(r.y + r.d - 0.3, Math.max(r.y + 0.3, y))];
  for (const l of levels) {
    const rooms = (ix.byLevel.get(l.id) ?? []).filter((r) => fixturesFor(r, m.furniture).length), groups: Room[][] = [];
    for (const r of rooms) { const g = groups.find((g) => g.some((o) => Math.hypot(o.x + o.w / 2 - (r.x + r.w / 2), o.y + o.d / 2 - (r.y + r.d / 2)) <= 7 && (o.unit === r.unit))); if (g) g.push(r); else groups.push([r]); }
    for (const g of groups) {
      const cx = g.reduce((n, r) => n + r.x + r.w / 2, 0) / g.length, cy = g.reduce((n, r) => n + r.y + r.d / 2, 0) / g.length;
      // Reuse a stack from the floor below when it still falls inside this group of rooms, so pipes run straight down.
      let stack = out.stacks.find((s) => g.some((r) => s.x >= r.x - 0.6 && s.x <= r.x + r.w + 0.6 && s.y >= r.y - 0.6 && s.y <= r.y + r.d + 0.6) && Math.hypot(s.x - cx, s.y - cy) < 4.5);
      if (!stack) {
        const home = [...g].sort((a, b) => Math.hypot(a.x + a.w / 2 - cx, a.y + a.d / 2 - cy) - Math.hypot(b.x + b.w / 2 - cx, b.y + b.d / 2 - cy))[0];
        const corner = (cx2: number, cy2: number): Pt => inset(home, cx2 < home.x + home.w / 2 ? home.x : home.x + home.w, cy2 < home.y + home.d / 2 ? home.y : home.y + home.d);
        const [x, y] = corner(cx, cy); stack = { id: `SS${out.stacks.length + 1}`, x: round(x, 2), y: round(y, 2) }; out.stacks.push(stack);
        out.risers.push({ id: `CW${out.risers.length + 1}`, x: round(Math.min(home.x + home.w - 0.2, stack.x + (stack.x > home.x + home.w / 2 ? -0.4 : 0.4)), 2), y: stack.y });
      }
      const riser = out.risers[out.stacks.indexOf(stack)] ?? out.risers[0];
      for (const r of g) {
        const kinds = fixturesFor(r, m.furniture);
        // Fixtures stand along the wall that is nearest the stack.
        const dl = Math.abs(stack.x - r.x), dr = Math.abs(stack.x - (r.x + r.w)), dt = Math.abs(stack.y - r.y), db = Math.abs(stack.y - (r.y + r.d)), best = Math.min(dl, dr, dt, db);
        const alongX = best === dt || best === db, fixed = best === dt ? r.y + 0.35 : best === db ? r.y + r.d - 0.35 : best === dl ? r.x + 0.35 : r.x + r.w - 0.35;
        const span = alongX ? r.w : r.d, side: 1 | -1 = alongX ? (fixed < r.y + r.d / 2 ? 1 : -1) : (fixed < r.x + r.w / 2 ? 1 : -1), from0 = alongX ? r.x : r.y;
        // Fixtures stand side by side along the wall, each as long as it really is, and a second row starts when the wall is full.
        const rows: { kind: FixtureKind; u: number; row: number }[] = []; let cursor = 0.2, row = 0;
        for (const kind of kinds) { if (cursor + WIDTH[kind] > span - 0.2 && cursor > 0.25) { row++; cursor = 0.2; } rows.push({ kind, u: from0 + cursor + WIDTH[kind] / 2, row }); cursor += WIDTH[kind] + 0.1; }
        rows.forEach(({ kind, u, row: rowNo }, i) => {
          const along = fixed + side * rowNo * 0.9, x = alongX ? u : along, y = alongX ? along : u, id = `${l.id}-${r.id}-${i}`;
          out.fixtures.push({ id, levelId: l.id, roomId: r.id, kind, x: round(x, 2), y: round(y, 2), alongX, side });
          out.pipes.push({ levelId: l.id, kind: "drain", pts: alongX ? [[x, y], [stack.x, y], [stack.x, stack.y]] : [[x, y], [x, stack.y], [stack.x, stack.y]] });
          const feed = (kindOfPipe: "cold" | "hot", off: number): Pipe => ({ levelId: l.id, kind: kindOfPipe, pts: alongX ? [[riser.x + off, riser.y], [riser.x + off, y + side * 0.2], [x + off * 0.4, y + side * 0.2]] : [[riser.x, riser.y + off], [x + side * 0.2, riser.y + off], [x + side * 0.2, y + off * 0.4]] });
          out.pipes.push(feed("cold", 0.1));          if (HOT[kind]) out.pipes.push(feed("hot", 0.2));
        });
      }
      if (g.some((r) => fixturesFor(r, m.furniture).some((k) => HOT[k]))) out.heaters.push({ levelId: l.id, x: round(riser.x + 0.45, 2), y: round(riser.y + 0.45, 2) });
    }
  }
  const g0 = levels[0];
  if (g0 && out.stacks.length) {
    const door = (ix.byLevel.get(g0.id) ?? []).find((r) => r.role === "entrance"), mx = door ? door.x + door.w / 2 : out.risers[0].x;
    out.meter = [round(mx, 2), round(g0.depth + 1.6, 2)];
    const groundStacks = out.stacks.filter((s) => out.fixtures.some((f) => f.levelId === g0.id && Math.hypot(f.x - s.x, f.y - s.y) < 6));
    const feedAt = out.risers[out.stacks.indexOf(groundStacks[0] ?? out.stacks[0])];
    out.pipes.push({ levelId: g0.id, kind: "main", pts: [out.meter, [out.meter[0], feedAt.y], [feedAt.x, feedAt.y]] });
    out.manhole = [round(Math.max(...out.stacks.map((s) => s.x)) + 1.2, 2), round(g0.depth + 3.2, 2)];
    for (const s of groundStacks) out.pipes.push({ levelId: g0.id, kind: "sewer", pts: [[s.x, s.y], [s.x, out.manhole[1]], out.manhole] });
  }
  for (const f of out.fixtures) { out.totals.fixtures[f.kind] = (out.totals.fixtures[f.kind] ?? 0) + 1; out.totals.units += FIXTURE_UNITS[f.kind]; }
  for (const p of out.pipes) { const l = length(p.pts); if (p.kind === "cold" || p.kind === "main") out.totals.cold += l; else if (p.kind === "hot") out.totals.hot += l; else out.totals.drain += l; }
  for (const k of ["cold", "hot", "drain"] as const) out.totals[k] = Math.round(out.totals[k]);
  if (!out.stacks.length) out.notes.push("This design has no bathrooms, kitchens or laundry, so no plumbing is drawn.");
  else {
    out.notes.push("Stacks run straight down from floor to floor where the rooms above line up with the rooms below. Where they do not, an engineer must offset them.");
    out.notes.push("Pipe sizes, falls, venting, water pressure, storage tanks, pumps, hot water plant, fire fighting water and the connection to the public water and sewer are for a plumbing engineer.");
  }
  return out;
}

// Electrical -----------------------------------------------------------------------------------
export type PointKind = "light" | "socket" | "switch" | "cooker" | "heater" | "ac" | "fan";
export interface Point { levelId: string; roomId: string; kind: PointKind; x: number; y: number }
export interface Board { id: string; levelId: string; x: number; y: number; main: boolean; unit: string | null }
export interface Run { levelId: string; pts: Pt[]; dedicated: boolean }
export interface Circuit { board: string; name: string; kind: "lighting" | "sockets" | "cooker" | "heater" | "ac"; points: number }
export interface Electrical { points: Point[]; boards: Board[]; risers: { levelId: string; x: number; y: number }[]; runs: Run[]; circuits: Circuit[]; totals: { points: Partial<Record<PointKind, number>>; circuits: number; connectedKw: number; cable: number }; notes: string[] }
/** Connected loads used to total the points. Assumed values, not demand figures. */
export const KW: Record<PointKind, number> = { light: 0.06, socket: 0.25, switch: 0, cooker: 6, heater: 3, ac: 1.5, fan: 0.04 };

export function designElectrical(m: BuildingModel, ix: ModelIndex, site: Site): Electrical {
  const out: Electrical = { points: [], boards: [], risers: [], runs: [], circuits: [], totals: { points: {}, circuits: 0, connectedKw: 0, cable: 0 }, notes: [] };
  const cooling = hotClimate(site.country), plumbing = designPlumbing(m, ix);
  const levels = [...m.levels].filter((l) => l.index >= 0).sort((a, b) => a.index - b.index);
  const stair = m.rooms.find((r) => r.role === "stair");
  for (const l of levels) {
    const rooms = ix.byLevel.get(l.id) ?? [], corridor = rooms.find((r) => r.role === "corridor");
    const doorsOf = (r: Room) => m.openings.filter((o) => o.levelId === l.id && o.kind !== "window" && (o.roomId === r.id || o.other === r.id)).flatMap((o) => { const g = openingSegment(m, ix, o); return g ? [{ o, g }] : []; });
    const add = (roomId: string, kind: PointKind, x: number, y: number) => out.points.push({ levelId: l.id, roomId, kind, x: round(x, 2), y: round(y, 2) });
    // Boards: the main board near the entrance, then one per flat, or one per floor in other buildings.
    const units = [...new Set(rooms.filter((r) => r.unit).map((r) => r.unit!))];
    const inside = (r: Room, dx: number, dy: number): Pt => [Math.min(r.x + r.w - 0.25, Math.max(r.x + 0.25, dx)), Math.min(r.y + r.d - 0.25, Math.max(r.y + 0.25, dy))];
    if (l.index === 0) { const home = rooms.find((r) => r.role === "entrance") ?? rooms.find((r) => /plant|utility|store|service/i.test(r.name)) ?? rooms[0]; const [x, y] = inside(home, home.x + 0.3, home.y + 0.3); out.boards.push({ id: "MDB", levelId: l.id, x: round(x, 2), y: round(y, 2), main: true, unit: null }); }
    for (const u of units) {
      const mine = rooms.filter((r) => r.unit === u), hall = mine.find((r) => r.category === "circulation") ?? mine[0], [x, y] = inside(hall, hall.x + hall.w / 2, hall.y + hall.d / 2);
      out.boards.push({ id: `DB-${l.index}.${out.boards.filter((b) => b.levelId === l.id && !b.main).length + 1}`, levelId: l.id, x: round(x, 2), y: round(y, 2), main: false, unit: u });
    }
    if (!units.length && corridor) { const [x, y] = inside(corridor, (stair ? stair.x + stair.w : 0) + 0.5, corridor.y + 0.3); out.boards.push({ id: `DB-${l.index}`, levelId: l.id, x: round(x, 2), y: round(y, 2), main: false, unit: null }); }
    if (corridor) { const [x, y] = inside(corridor, (stair ? stair.x + stair.w : 0) + 0.35, corridor.y + corridor.d - 0.3); out.risers.push({ levelId: l.id, x: round(x, 2), y: round(y, 2) }); }
    for (const r of rooms) {
      if (r.role === "stair" || r.role === "lift") continue;
      const a = area(r), per = 2 * (r.w + r.d), doors = doorsOf(r), center = (g: { x1: number; y1: number; x2: number; y2: number }): Pt => [(g.x1 + g.x2) / 2, (g.y1 + g.y2) / 2];
      const nl = r.role === "corridor" ? Math.max(1, Math.round(Math.max(r.w, r.d) / 3.5)) : Math.max(1, Math.round(a / 9)), long = r.w >= r.d;
      for (let i = 0; i < nl; i++) { const f = (i + 0.5) / nl; add(r.id, "light", long ? r.x + r.w * f : r.x + r.w / 2, long ? r.y + r.d / 2 : r.y + r.d * f); }
      for (const { g } of doors) { const [dx, dy] = center(g), h = isHorizontal(g), w = segmentLength(g), toRoom = h ? (dy > r.y + r.d / 2 ? -0.15 : 0.15) : (dx > r.x + r.w / 2 ? -0.15 : 0.15); add(r.id, "switch", h ? dx + w / 2 + 0.25 : dx + toRoom, h ? dy + toRoom : dy + w / 2 + 0.25); }
      const ns = r.category === "kitchen" ? 6 : r.category === "wet" ? 1 : r.role === "corridor" ? Math.max(1, Math.round(per / 12)) : ["sleeping", "living", "work", "dwelling", "teaching", "care", "assembly", "retail", "flexible"].includes(r.category) ? Math.max(3, Math.ceil(per / 4.2)) : 1;
      for (let i = 0; i < ns; i++) {
        let t = ((i + 0.5) / ns) * per, x: number, y: number;
        if (t < r.w) { x = r.x + t; y = r.y + 0.12; } else if ((t -= r.w) < r.d) { x = r.x + r.w - 0.12; y = r.y + t; } else if ((t -= r.d) < r.w) { x = r.x + r.w - t; y = r.y + r.d - 0.12; } else { t -= r.w; x = r.x + 0.12; y = r.y + r.d - t; }
        if (doors.some(({ g }) => Math.hypot(center(g)[0] - x, center(g)[1] - y) < 0.65)) { x = Math.min(r.x + r.w - 0.12, Math.max(r.x + 0.12, x + (x > r.x + r.w / 2 ? -0.7 : 0.7))); }
        add(r.id, "socket", x, y);
      }
      if (r.category === "kitchen") { const [x, y] = inside(r, r.x + r.w - 0.4, r.y + 0.4); add(r.id, "cooker", x, y); }
      if (r.category === "wet") { const [x, y] = inside(r, r.x + r.w / 2, r.y + 0.25); add(r.id, "fan", x, y); }
      if (cooling && ["sleeping", "living", "work", "dwelling", "teaching", "care", "assembly"].includes(r.category) && a >= 8) { const [x, y] = inside(r, r.x + r.w / 2, r.y + 0.25); add(r.id, "ac", x, y); }
    }
    for (const h of plumbing.heaters.filter((q) => q.levelId === l.id)) { const r = rooms.find((q) => h.x >= q.x && h.x <= q.x + q.w && h.y >= q.y && h.y <= q.y + q.d); if (r) add(r.id, "heater", h.x, h.y); }
    // Cables run along the corridor or hall to each room's door, then to the lights.
    for (const r of rooms) {
      if (r.role === "stair" || r.role === "lift" || !rooms.length) continue;
      const board = out.boards.find((b) => b.levelId === l.id && (b.unit ? b.unit === r.unit : !b.main)) ?? out.boards.find((b) => b.levelId === l.id);
      const d = doorsOf(r)[0]; if (!board || !d) continue;
      const [dx, dy] = [(d.g.x1 + d.g.x2) / 2, (d.g.y1 + d.g.y2) / 2], lights = out.points.filter((p) => p.levelId === l.id && p.roomId === r.id && p.kind === "light");
      const trunk: Pt[] = [[board.x, board.y], isHorizontal(d.g) ? [dx, board.y] : [board.x, dy], [dx, dy]];
      out.runs.push({ levelId: l.id, pts: trunk, dedicated: false });
      if (lights.length) out.runs.push({ levelId: l.id, pts: [[dx, dy], ...lights.map((p): Pt => [p.x, p.y])], dedicated: false });
    }
    // Dedicated runs for the cooker and water heater.
    for (const p of out.points.filter((q) => q.levelId === l.id && (q.kind === "cooker" || q.kind === "heater"))) { const board = out.boards.find((b) => b.levelId === l.id && !b.main) ?? out.boards.find((b) => b.levelId === l.id); if (board) out.runs.push({ levelId: l.id, pts: [[board.x, board.y], [p.x, board.y], [p.x, p.y]], dedicated: true }); }
    // Circuits per board: about ten light points or eight sockets each, and one each for big loads.
    for (const b of out.boards.filter((x) => x.levelId === l.id && !x.main)) {
      const mine = out.points.filter((p) => p.levelId === l.id && (b.unit ? rooms.find((r) => r.id === p.roomId)?.unit === b.unit : true));
      const count = (k: PointKind) => mine.filter((p) => p.kind === k).length;
      for (const [kind, per, label] of [["light", 10, "Lighting"], ["socket", 8, "Sockets"]] as const) for (let i = 0, n = Math.ceil(count(kind) / per); i < n; i++) out.circuits.push({ board: b.id, name: `${label} ${i + 1}`, kind: kind === "light" ? "lighting" : "sockets", points: Math.min(per, count(kind) - i * per) });
      for (const [kind, label, k] of [["cooker", "Cooker", "cooker"], ["heater", "Water heater", "heater"], ["ac", "Cooling", "ac"]] as const) for (let i = 0; i < count(kind); i++) out.circuits.push({ board: b.id, name: `${label} ${count(kind) > 1 ? i + 1 : ""}`.trim(), kind: k, points: 1 });
    }
  }
  for (const p of out.points) { out.totals.points[p.kind] = (out.totals.points[p.kind] ?? 0) + 1; out.totals.connectedKw += KW[p.kind]; }
  out.totals.connectedKw = Math.round(out.totals.connectedKw * 10) / 10; out.totals.circuits = out.circuits.length;
  out.totals.cable = Math.round(out.runs.reduce((n, r) => n + length(r.pts), 0));
  out.notes.push("Circuit sizes, cable and breaker sizes, earthing, lightning protection, demand and diversity, the supply from the utility, emergency lighting and fire alarm are for an electrical engineer.");
  if (cooling) out.notes.push("A cooling point is shown in each main room because homes in this climate are usually cooled. Confirm the cooling method with a mechanical engineer.");
  return out;
}
