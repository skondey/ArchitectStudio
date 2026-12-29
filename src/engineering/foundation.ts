// A concept foundation layout: where columns could go, what load each one
// might carry, and how big a pad footing would be for a given allowable
// bearing pressure. It is a planning aid for the conversation with a structural
// engineer. It is not a design, and every number that is an assumption says so.
import { area, EPS, indexModel, round, wallLines, type Segment } from "@/model/geometry";
import type { BuildingModel, Site } from "@/model/schema";
import { effectiveSoil, soilWarnings } from "./soil";

/** Service loads used for the concept, in kN per m² of floor. They are assumptions, not code values. */
export const LOADS = { residential: 9, other: 11, roof: 4.5, outsideWall: 7, insideWall: 3.5, footingWeight: 1.1, spacing: 5.5, minColumnGap: 0.9 };
export interface Column { id: string; x: number; y: number; load: number; mark: string; size: number }
export interface FootingType { mark: string; size: number; thick: number; count: number; maxLoad: number }
export interface Foundation {
  levelId: string; levelName: string; width: number; depth: number; columns: Column[]; types: FootingType[]; beams: Segment[]; beamLength: number; walls: Segment[];
  bearing: number; source: ReturnType<typeof effectiveSoil>["source"]; placeholder: boolean; depthToBase: number; depthAssumed: boolean;
  totalLoad: number; coverage: number; overlaps: number; raft: boolean; assumptions: string[]; notes: string[];
}

const ceilTo = (v: number, step: number) => Math.ceil(v / step - 1e-9) * step;
const onSegment = (x: number, y: number, s: Segment, tol = 0.03) => x >= Math.min(s.x1, s.x2) - tol && x <= Math.max(s.x1, s.x2) + tol && y >= Math.min(s.y1, s.y2) - tol && y <= Math.max(s.y1, s.y2) + tol && (Math.abs(s.x1 - s.x2) < EPS ? Math.abs(x - s.x1) <= tol : Math.abs(y - s.y1) <= tol);
const horizontal = (s: Segment) => Math.abs(s.y1 - s.y2) < EPS;

/** Joins touching wall pieces on one line into runs. */
function runs(segs: Segment[]): Segment[] {
  const groups = new Map<string, [number, number][]>();
  for (const s of segs) { const h = horizontal(s), fixed = round(h ? s.y1 : s.x1, 2), a = Math.min(h ? s.x1 : s.y1, h ? s.x2 : s.y2), b = Math.max(h ? s.x1 : s.y1, h ? s.x2 : s.y2), k = `${h ? "h" : "v"}|${fixed}`; groups.set(k, [...(groups.get(k) ?? []), [a, b]]); }
  const out: Segment[] = [];
  for (const [k, list] of groups) {
    const h = k.startsWith("h"), fixed = Number(k.split("|")[1]); list.sort((p, q) => p[0] - q[0]);
    let cur = [...list[0]] as [number, number];
    const push = () => out.push(h ? { x1: cur[0], y1: fixed, x2: cur[1], y2: fixed } : { x1: fixed, y1: cur[0], x2: fixed, y2: cur[1] });
    for (const [a, b] of list.slice(1)) { if (a <= cur[1] + 0.05) cur[1] = Math.max(cur[1], b); else { push(); cur = [a, b]; } }
    push();
  }
  return out;
}

export function designFoundation(m: BuildingModel, site: Site): Foundation {
  const ix = indexModel(m), levels = [...m.levels].sort((a, b) => a.index - b.index), base = levels[0], soil = effectiveSoil(site);
  const baseWalls = wallLines(m, ix, base), top = levels.at(-1)!, residential = !m.rooms.some((r) => ["assembly", "teaching", "care", "retail", "work"].includes(r.category));
  const near = (r: string) => ix.rooms.get(r)!;
  // Walls that carry the building: the outside walls, walls around stairs, lifts and corridors, and walls between flats.
  const structural: Segment[] = [...baseWalls.outside.map((w) => w.seg), ...baseWalls.inside.filter((w) => { const a = near(w.a), b = near(w.b); return a.role !== "room" || b.role !== "room" || (!!(a.unit || b.unit) && a.unit !== b.unit); }).map((w) => w.seg)];
  const every = [...baseWalls.outside.map((w) => w.seg), ...baseWalls.inside.map((w) => w.seg)];
  const spots: [number, number][] = [];
  const add = (x: number, y: number) => { if (!spots.some(([a, b]) => Math.hypot(a - x, b - y) < LOADS.minColumnGap)) spots.push([round(x, 2), round(y, 2)]); };
  // Columns where walls end or meet a carrying wall.
  for (const s of every) for (const [x, y] of [[s.x1, s.y1], [s.x2, s.y2]]) if (structural.some((t) => onSegment(x, y, t))) add(x, y);
  // Extra columns so no carrying wall spans more than the spacing.
  const lines = runs(structural);
  for (const r of lines) {
    const h = horizontal(r), a = Math.min(h ? r.x1 : r.y1, h ? r.x2 : r.y2), b = Math.max(h ? r.x1 : r.y1, h ? r.x2 : r.y2);
    const at = spots.filter(([x, y]) => onSegment(x, y, r, LOADS.minColumnGap * 0.6)).map(([x, y]) => (h ? x : y)).concat([a, b]).sort((p, q) => p - q);
    for (let i = 1; i < at.length; i++) { const gap = at[i] - at[i - 1], n = Math.ceil(gap / LOADS.spacing) - 1; for (let k = 1; k <= n; k++) { const v = at[i - 1] + (gap * k) / (n + 1); add(h ? v : r.x1, h ? r.y1 : v); } }
  }
  if (!spots.length) add(0, 0);
  const cols: Column[] = spots.sort((p, q) => p[1] - q[1] || p[0] - q[0]).map(([x, y], i) => ({ id: `C${i + 1}`, x, y, load: 0, mark: "", size: 0 }));

  // Every bit of floor, roof and wall sends its weight to the nearest column.
  const nearest = (x: number, y: number) => { let best = cols[0], d = Infinity; for (const c of cols) { const e = (c.x - x) ** 2 + (c.y - y) ** 2; if (e < d) { d = e; best = c; } } return best; };
  let total = 0;
  for (const l of levels) {
    const rooms = ix.byLevel.get(l.id)!, plate = rooms.reduce((n, r) => n + area(r), 0), step = Math.max(0.5, Math.sqrt(plate / 3000));
    const carries = l.index > base.index || (l === top && l.index === base.index);
    const q = l === top ? LOADS.roof + (l.index > base.index ? (residential ? LOADS.residential : LOADS.other) : 0) : residential ? LOADS.residential : LOADS.other;
    if (carries) for (const r of rooms) { const nx = Math.max(1, Math.round(r.w / step)), ny = Math.max(1, Math.round(r.d / step)), each = (q * area(r)) / (nx * ny); for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { nearest(r.x + ((i + 0.5) * r.w) / nx, r.y + ((j + 0.5) * r.d) / ny).load += each; total += each; } }
    const w = wallLines(m, ix, l);
    for (const [list, kn] of [[w.outside.map((x) => x.seg), LOADS.outsideWall], [w.inside.map((x) => x.seg), LOADS.insideWall]] as const) for (const s of list) {
      const len = Math.hypot(s.x2 - s.x1, s.y2 - s.y1), n = Math.max(1, Math.round(len / 0.5)), each = (kn * (l.height / 3.2) * len) / n;
      for (let i = 0; i < n; i++) { const f = (i + 0.5) / n; nearest(s.x1 + (s.x2 - s.x1) * f, s.y1 + (s.y2 - s.y1) * f).load += each; total += each; }
    }
  }

  // Pad sizes: area = load / allowable pressure, rounded up. Close sizes are merged upward to keep the schedule short.
  for (const c of cols) c.size = Math.max(1, ceilTo(Math.sqrt((c.load * LOADS.footingWeight) / soil.bearing), 0.1));
  const classes = [...new Set(cols.map((c) => round(c.size, 1)))].sort((a, b) => a - b);
  while (classes.length > 6) { let at = 0, gap = Infinity; for (let i = 0; i < classes.length - 1; i++) if (classes[i + 1] - classes[i] < gap) { gap = classes[i + 1] - classes[i]; at = i; } classes.splice(at, 1); }
  for (const c of cols) { c.size = classes.find((s) => s >= round(c.size, 1) - 1e-6) ?? classes.at(-1)!; c.mark = `F${classes.indexOf(c.size) + 1}`; }
  const types: FootingType[] = classes.map((size, i) => { const own = cols.filter((c) => c.size === size); return { mark: `F${i + 1}`, size, thick: Math.max(0.35, ceilTo(size * 0.25, 0.05)), count: own.length, maxLoad: Math.round(Math.max(...own.map((c) => c.load))) }; });

  // Ground beams join neighbouring columns along each carrying wall.
  const beams: Segment[] = [];
  for (const r of lines) {
    const h = horizontal(r), on = cols.filter((c) => onSegment(c.x, c.y, r, 0.45)).sort((p, q) => (h ? p.x - q.x : p.y - q.y));
    for (let i = 1; i < on.length; i++) beams.push(h ? { x1: on[i - 1].x, y1: r.y1, x2: on[i].x, y2: r.y1 } : { x1: r.x1, y1: on[i - 1].y, x2: r.x1, y2: on[i].y });
  }
  const footprint = ix.byLevel.get(base.id)!.reduce((n, r) => n + area(r), 0);
  const covered = cols.reduce((n, c) => n + c.size ** 2, 0);
  let overlaps = 0;
  for (let i = 0; i < cols.length; i++) for (let j = i + 1; j < cols.length; j++) { const lim = (cols[i].size + cols[j].size) / 2 - 0.02; if (Math.abs(cols[i].x - cols[j].x) < lim && Math.abs(cols[i].y - cols[j].y) < lim) overlaps++; }
  const coverage = covered / Math.max(footprint, 1), raft = coverage > 0.5 || overlaps > Math.max(2, cols.length * 0.3);

  const assumptions = [
    `Allowable bearing pressure ${soil.bearing} kPa. ${soil.placeholder ? "This is a low placeholder because no ground data was given. It is not a soil test result." : soil.source === "tested" ? "From a ground investigation report that you confirmed." : soil.source === "extracted" ? "Read from a file by the app. Not yet confirmed against the report." : soil.source === "user" ? "Typed in by you. Not checked against a report." : "Your own assumption."}`,
    `Service loads: floors ${residential ? LOADS.residential : LOADS.other} kN/m², roof ${LOADS.roof} kN/m², outside walls ${LOADS.outsideWall} kN/m, inside walls ${LOADS.insideWall} kN/m (per 3.2 m storey). Assumed, not from a loading code.`,
    `Footings are square pads, ${LOADS.footingWeight} times the column load, thickness one quarter of the width. Base of footing ${soil.depth} m below ground${soil.depthAssumed ? " (assumed, no report value)" : ""}.`,
    "Columns are placed where walls end or meet a carrying wall, and no further apart than " + LOADS.spacing + " m.",
  ];
  const notes: string[] = [];
  if (raft) notes.push(`The pads would cover ${Math.round(coverage * 100)}% of the footprint${overlaps ? ` and ${overlaps} pairs overlap` : ""}. A raft or strip footings are likely. A structural engineer must choose and design them.`);
  else if (overlaps) notes.push(`${overlaps} pairs of pads overlap. Those footings would be combined or replaced by strips.`);
  if (soil.placeholder) notes.push("Add a soil test report or type in the allowable bearing pressure on the Site page to size the pads for your ground.");
  if (site.ground === "fill" || site.ground === "sloping") notes.push(site.ground === "fill" ? "Made ground needs a ground investigation. Footings must go below it." : "Sloping land needs a level survey and a stability check by an engineer.");
  notes.push(...soilWarnings(site.soil));
  notes.push("Settlement, uplift, seismic, wind, groundwater, adjacent buildings and reinforcement are not checked. A structural and a geotechnical engineer must review this layout before anything is built.");
  return { levelId: base.id, levelName: base.name, width: base.width, depth: base.depth, columns: cols, types, beams, beamLength: round(beams.reduce((n, b) => n + Math.hypot(b.x2 - b.x1, b.y2 - b.y1), 0), 1), walls: structural, bearing: soil.bearing, source: soil.source, placeholder: soil.placeholder, depthToBase: soil.depth, depthAssumed: soil.depthAssumed, totalLoad: Math.round(total), coverage, overlaps, raft, assumptions, notes };
}
