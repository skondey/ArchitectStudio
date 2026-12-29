// Concept fire escape layout: the way from every room to a stair or an exit,
// how far it is, and where fire doors, alarm call points, extinguishers and
// compartment walls would usually go. The distances are straight runs through
// the doors drawn, and the flags use common planning figures, not the limits of
// any code. A fire engineer decides everything that matters here.
import { area, openingSegment, round, wallLines, type ModelIndex, type Segment } from "@/model/geometry";
import type { BuildingModel, Room } from "@/model/schema";
import type { Pt } from "./services";

/** Common planning figures. Codes differ by country, use and sprinklers, so these only raise a flag. */
export const FLAGS = { travel: 30, deadEnd: 15, singleStairFloors: 3, tall: 7, extinguisherArea: 200 };
export interface Route { roomId: string; name: string; pts: Pt[]; length: number; stairId: string | null }
export interface FireLevel { levelId: string; routes: Route[]; worst: Route | null; deadEnd: number; extinguishers: Pt[]; callPoints: Pt[]; exits: Pt[]; fireDoors: Pt[]; compartments: Segment[] }
export interface Fire { levels: FireLevel[]; stairCount: number; flags: string[]; notes: string[] }
const manhattan = (a: Pt, b: Pt) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);
const len = (p: Pt[]) => p.slice(1).reduce((n, q, i) => n + Math.hypot(q[0] - p[i][0], q[1] - p[i][1]), 0);

export function designFire(m: BuildingModel, ix: ModelIndex): Fire {
  const out: Fire = { levels: [], stairCount: 0, flags: [], notes: [] }, levels = [...m.levels].filter((l) => l.index >= 0).sort((a, b) => a.index - b.index);
  out.stairCount = m.rooms.filter((r) => r.levelId === levels[0]?.id && r.role === "stair").length;
  for (const l of levels) {
    const rooms = ix.byLevel.get(l.id) ?? [], corridors = rooms.filter((r) => r.role === "corridor"), stairs = rooms.filter((r) => r.role === "stair");
    const mid = (g: Segment): Pt => [(g.x1 + g.x2) / 2, (g.y1 + g.y2) / 2];
    const doorOf = (a: Room, others: Set<string>) => { const o = m.openings.find((q) => q.levelId === l.id && q.kind !== "window" && ((q.roomId === a.id && others.has(q.other)) || (q.other === a.id && others.has(q.roomId)))); const g = o && openingSegment(m, ix, o); return g ? mid(g) : null; };
    const corrIds = new Set(corridors.map((c) => c.id)), targets: { pt: Pt; stair: string | null }[] = [];
    for (const s of stairs) { const d = doorOf(s, corrIds); if (d) targets.push({ pt: d, stair: s.id }); }
    const exits: Pt[] = [];
    if (l.index === 0) for (const o of m.openings) if (o.levelId === l.id && o.kind === "door" && o.other.startsWith("out:")) { const g = openingSegment(m, ix, o); if (g) { exits.push(mid(g)); targets.push({ pt: mid(g), stair: null }); } }
    const routes: Route[] = [];
    for (const r of rooms) {
      if (r.role !== "room" && r.role !== "entrance") continue;
      if (r.within) continue;
      const group = r.unit ? new Set(rooms.filter((x) => x.unit === r.unit).map((x) => x.id)) : new Set([r.id]);
      const door = [...group].map((id) => rooms.find((x) => x.id === id)!).map((x) => doorOf(x, corrIds)).find((d) => d);
      if (!door || !targets.length) continue;
      const start: Pt = [r.x + r.w / 2, r.y + r.d / 2], best = targets.map((t) => ({ t, d: manhattan(door, t.pt) })).sort((a, b) => a.d - b.d)[0];
      const near = corridors.find((c) => door[0] >= c.x - 0.2 && door[0] <= c.x + c.w + 0.2 && door[1] >= c.y - 0.2 && door[1] <= c.y + c.d + 0.2), horizontal = near ? near.w >= near.d : true;
      const along: Pt[] = near ? (horizontal ? [[door[0], near.y + near.d / 2], [best.t.pt[0], near.y + near.d / 2]] : [[near.x + near.w / 2, door[1]], [near.x + near.w / 2, best.t.pt[1]]]) : [];
      const pts: Pt[] = [start, door, ...along, best.t.pt];
      routes.push({ roomId: r.id, name: r.name.includes(": ") ? r.name.split(": ")[0] : r.name, pts, length: round(len(pts), 1), stairId: best.t.stair });
    }
    const worst = routes.reduce<Route | null>((a, b) => (!a || b.length > a.length ? b : a), null);
    // A corridor with one stair is a dead end beyond the last door, measured to the stair.
    const deadEnd = stairs.length === 1 && !exits.length ? Math.max(0, ...routes.map((r) => (r.pts.length > 3 ? manhattan(r.pts[1], r.pts.at(-1)!) : 0))) : 0;
    const total = rooms.reduce((n, r) => n + area(r), 0), n = Math.max(1, Math.ceil(total / FLAGS.extinguisherArea)), c = corridors.sort((a, b) => b.w * b.d - a.w * a.d)[0];
    const extinguishers: Pt[] = c ? Array.from({ length: n }, (_, i): Pt => (c.w >= c.d ? [c.x + (c.w * (i + 0.5)) / n, c.y + 0.3] : [c.x + 0.3, c.y + (c.d * (i + 0.5)) / n])) : (exits.length ? exits.map((e): Pt => [e[0] + 0.6, e[1] - 0.4]) : []);
    const callPoints: Pt[] = [...targets.map((t) => t.pt)];
    const fireDoors: Pt[] = [];
    for (const o of m.openings) if (o.levelId === l.id && o.kind !== "window") { const a = ix.rooms.get(o.roomId), b = ix.rooms.get(o.other); if (!a || !b) continue; const flat = (a.unit && !b.unit) || (b.unit && !a.unit) || (a.unit && b.unit && a.unit !== b.unit), core = a.role === "stair" || b.role === "stair" || a.role === "lift" || b.role === "lift"; if (flat && (corrIds.has(a.id) || corrIds.has(b.id)) || core) { const g = openingSegment(m, ix, o); if (g) fireDoors.push(mid(g)); } }
    const w = wallLines(m, ix, l), compartments = w.inside.filter((x) => { const a = ix.rooms.get(x.a)!, b = ix.rooms.get(x.b)!; return (a.unit !== b.unit && (a.unit || b.unit)) || a.role === "stair" || b.role === "stair" || a.role === "lift" || b.role === "lift"; }).map((x) => x.seg);
    out.levels.push({ levelId: l.id, routes, worst, deadEnd: round(deadEnd, 1), extinguishers, callPoints, exits, fireDoors, compartments });
  }
  const floors = levels.length, worst = Math.max(0, ...out.levels.map((l) => l.worst?.length ?? 0)), dead = Math.max(0, ...out.levels.map((l) => l.deadEnd));
  if (out.stairCount <= 1 && floors >= FLAGS.singleStairFloors) out.flags.push(`One stair serves ${floors} floors. Many codes ask for a second stair, a protected lobby or sprinklers at this height. A fire engineer must decide.`);
  if (worst > FLAGS.travel) out.flags.push(`The longest walk to a stair or exit is ${worst.toFixed(1)} m, more than the ${FLAGS.travel} m often used as a planning figure.`);
  if (dead > FLAGS.deadEnd) out.flags.push(`A dead-end corridor of about ${dead.toFixed(1)} m leads to the only stair, more than the ${FLAGS.deadEnd} m often used as a planning figure.`);
  if (floors >= FLAGS.tall) out.flags.push(`${floors} floors is a tall building. It needs specialist high-rise fire design, with pressurised stairs, a fire lift and smoke control.`);
  out.notes.push("Distances are measured along straight runs through the doors drawn. Fire ratings, door types, smoke control, sprinklers, alarms, emergency lighting, fire fighting access and water supply are for a fire engineer. Nothing here shows compliance with a code.");
  return out;
}
