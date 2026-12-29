// Concept ventilation and cooling: how much window opening each room has, which
// faces it opens to, where an extract fan and duct would go for wet rooms and
// kitchens, and where cooling units would sit in a hot climate. The percentages
// use the window sizes drawn and a common planning figure, not a code.
import { area, outsideWall, round, segmentLength, type Face, type ModelIndex } from "@/model/geometry";
import { hotClimate } from "@/model/regions";
import type { BuildingModel, Site } from "@/model/schema";
import type { Pt } from "./services";

/** A common planning figure for window opening area as a share of floor area. Codes differ. */
export const OPENING_SHARE = 0.05;
export interface RoomAir { roomId: string; levelId: string; name: string; floorArea: number; windowArea: number; share: number; faces: Face[]; cross: boolean; mechanical: boolean; low: boolean; fan: Pt | null; duct: Pt[] | null; cooling: { indoor: Pt; outdoor: Pt } | null }
export interface Ventilation { rooms: RoomAir[]; notes: string[]; flags: string[] }
const FACE_AXIS: Record<Face, (r: { x: number; y: number; w: number; d: number }, level: { width: number; depth: number }) => Pt> = { N: (r) => [r.x + r.w / 2, -1.2], S: (r, l) => [r.x + r.w / 2, l.depth + 1.2], W: (r) => [-1.2, r.y + r.d / 2], E: (r, l) => [l.width + 1.2, r.y + r.d / 2] };

export function designVentilation(m: BuildingModel, ix: ModelIndex, site: Site): Ventilation {
  const out: Ventilation = { rooms: [], notes: [], flags: [] }, cooling = hotClimate(site.country);
  for (const l of m.levels.filter((x) => x.index >= 0)) for (const r of ix.byLevel.get(l.id) ?? []) {
    if (r.role === "stair" || r.role === "lift" || r.role === "corridor" || r.category === "circulation") continue;
    const wins = m.openings.filter((o) => o.roomId === r.id && o.kind === "window"), faces = [...new Set(wins.filter((o) => o.other.startsWith("out:")).map((o) => o.other.slice(4) as Face))];
    const winArea = wins.reduce((n, o) => n + o.width * o.height * (o.kind === "window" ? 0.5 : 1), 0), a = area(r), wet = r.category === "wet" || r.category === "kitchen";
    // Half of each window is counted as able to open, as most sliding and casement windows are.
    const share = a > 0 ? winArea / a : 0, low = share < OPENING_SHARE && !(wet && r.category === "wet" && a < 4);
    const edge = (["N", "S", "E", "W"] as Face[]).map((f) => ({ f, s: outsideWall(r, l, f) })).filter((x) => x.s).sort((p, q) => segmentLength(q.s!) - segmentLength(p.s!))[0];
    const mechanical = wet && (!faces.length || share < OPENING_SHARE), fan: Pt | null = wet ? [round(r.x + r.w / 2, 2), round(r.y + r.d / 2, 2)] : null;
    let duct: Pt[] | null = null;
    if (fan) { const target = edge ? FACE_AXIS[edge.f](r, l) : null; if (target) duct = edge!.f === "N" || edge!.f === "S" ? [fan, [fan[0], target[1]]] : [fan, [target[0], fan[1]]]; }
    let unit: RoomAir["cooling"] = null;
    if (cooling && ["sleeping", "living", "work", "dwelling", "teaching", "care", "assembly"].includes(r.category) && a >= 8 && edge) { const o = FACE_AXIS[edge.f](r, l); unit = { indoor: [round(r.x + r.w / 2, 2), round(r.y + 0.3, 2)], outdoor: [round(o[0], 2), round(o[1], 2)] }; }
    out.rooms.push({ roomId: r.id, levelId: l.id, name: r.name.includes(": ") ? `${r.name.split(": ")[0]}, ${r.name.split(": ")[1]}` : r.name, floorArea: round(a, 1), windowArea: round(winArea, 2), share: round(share, 3), faces, cross: faces.length >= 2 && faces.some((f) => ((f === "N" || f === "S") ? faces.includes(f === "N" ? "S" : "N") : faces.includes(f === "E" ? "W" : "E"))), mechanical, low, fan, duct, cooling: unit });
  }
  const lows = out.rooms.filter((r) => r.low && !r.mechanical);
  if (lows.length) out.flags.push(`${lows.length} rooms have less window opening than ${OPENING_SHARE * 100}% of the floor area, a common planning figure: ${[...new Set(lows.map((r) => r.name))].slice(0, 5).join(", ")}${lows.length > 5 ? " and others" : ""}.`);
  const dark = out.rooms.filter((r) => r.mechanical);
  if (dark.length) out.flags.push(`${dark.length} wet rooms or kitchens depend on an extract fan: ${[...new Set(dark.map((r) => r.name))].slice(0, 4).join(", ")}.`);
  out.notes.push("Window opening is half the glass area. Air change rates, duct sizes, fan ratings, make-up air, cooling loads and the choice between natural, mechanical and air-conditioned ventilation are for a mechanical engineer.");
  if (cooling) out.notes.push("Cooling units are placed because homes in this climate are usually cooled. Each outdoor unit sits on the outside wall nearest its room. Confirm the cooling method with a mechanical engineer.");
  return out;
}
