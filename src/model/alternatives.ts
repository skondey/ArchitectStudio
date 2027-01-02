// Alternative layouts for one confirmed brief.
//
// A pool of plans is generated (three layout kinds, several room arrangements
// and five outline shapes). Only plans that keep every requested room at close
// to its requested size, have no geometry problems and can be walked through are
// kept. Three are then chosen so that they differ as much as possible, measured
// on room adjacency, which side of the corridor rooms sit on, the outline and
// the share of circulation. Mirroring or stretching a plan does not make it new.
// Names and summaries are written from numbers measured on each plan.
import { applyEdit, geometryProblems, unreachableRooms } from "./edit";
import { generateModel, type LayoutKind } from "./generate";
import { area, indexModel, isHorizontal, recess, round, segmentLength, sharedWall, wallLines, outsideWall, FACES } from "./geometry";
import type { Brief, BuildingModel, Room, Site } from "./schema";

export const SHAPES = ["straight", "L", "U", "T", "stepped"] as const;
export type Shape = (typeof SHAPES)[number];
const KINDS: LayoutKind[] = ["compact", "slim", "courtyard"];
/** Room arrangements tried for each layout kind: 12 for a house or a small block, fewer for bigger buildings, so the wait stays short. */
const variantsFor = (b: Brief) => {
  const rooms = b.spaces.filter((s) => s.category !== "outdoor" && s.category !== "parking").reduce((n, s) => n + s.count * (s.floor === "every" ? b.storeys : 1), 0);
  return rooms <= 30 ? 12 : rooms <= 100 ? 6 : 2;
};
/** How far the front wall steps in, tried in this order. The first depth that keeps every room big enough is used. */
const DEPTHS = [3, 2, 1.2];
/** Two plans closer than this (0 to 1) count as the same plan. Measured on house, clinic and flats briefs, putting a different outline on the same room arrangement scores 0.12 at most, and a mirrored plan scores 0. Plans with rooms arranged differently score 0.2 to 0.6. So 0.2 means the rooms themselves must be arranged differently. */
export const MIN_DIVERSITY = 0.2;
/** A plan is left out when its usable room area is more than this many times that of the smallest plan that meets the brief. Bigger ones are padded with rooms nobody asked for. */
const OVERSIZE = 1.3;

const KEY = /^(compact|slim|courtyard)\.(\d{1,2})\.(straight|L|U|T|stepped)$/;
export const keyOf = (kind: LayoutKind, variant: number, shape: Shape) => `${kind}.${variant}.${shape}`;
/** Reads a key such as "compact.2.L". Returns null for anything else. */
export function parseKey(key: string): { kind: LayoutKind; variant: number; shape: Shape } | null {
  const m = KEY.exec(key);
  return m ? { kind: m[1] as LayoutKind, variant: Number(m[2]), shape: m[3] as Shape } : null;
}

/** Everything the brief asks for that this plan does not deliver. An empty list means the program is met. */
export function programProblems(brief: Brief, m: BuildingModel): string[] {
  const out: string[] = [];
  const floors = (s: Brief["spaces"][number]) => (s.floor === "every" ? brief.storeys : 1);
  for (const s of brief.spaces) {
    if (s.category === "outdoor") continue;
    if (s.category === "parking" && !(s.floor === "basement" && brief.basements)) continue;
    const rooms = m.rooms.filter((r) => r.spaceId === s.id), want = s.count * floors(s);
    if (s.category === "dwelling") {
      const units = new Map<string, number>();
      for (const r of rooms) if (r.unit) units.set(r.unit, (units.get(r.unit) ?? 0) + area(r));
      const count = units.size || rooms.length;
      if (count !== want) out.push(`${s.name}: ${count} of ${want} present.`);
      for (const a of units.values()) if (a < s.area * 0.9) { out.push(`${s.name}: ${a.toFixed(1)} m² is more than 10% under ${s.area} m².`); break; }
      continue;
    }
    if (rooms.length !== want) out.push(`${s.name}: ${rooms.length} of ${want} present.`);
    for (const r of rooms) if (r.target && area(r) < r.target * 0.9) { out.push(`${r.name}: ${area(r).toFixed(1)} m² is more than 10% under ${r.target} m².`); break; }
  }
  const cars = brief.spaces.filter((s) => s.category === "parking" && !(s.floor === "basement" && brief.basements)).reduce((n, s) => n + s.count, 0);
  if (cars && m.outside.filter((o) => o.kind === "parking").reduce((n, o) => n + o.bays, 0) !== cars) out.push("Parking: the requested spaces are not all drawn.");
  if (m.levels.filter((l) => l.index >= 0).length !== brief.storeys || m.levels.filter((l) => l.index < 0).length !== brief.basements) out.push("The number of floors differs from the brief.");
  return out;
}

const problemsOf = (brief: Brief, m: BuildingModel) => [...programProblems(brief, m), ...geometryProblems(m), ...unreachableRooms(m).map((r) => `${r.name} cannot be reached.`)];

/** Puts the chosen outline on a generated plan. The first step-in depth that keeps the program is used. */
function shaped(brief: Brief, base: BuildingModel, shape: Shape): BuildingModel {
  if (shape === "straight") {
    const bad = problemsOf(brief, base);
    if (bad.length) throw new Error(`This arrangement does not meet the brief. ${bad[0]}`);
    return base;
  }
  let last = "The outline does not fit.";
  for (const depth of DEPTHS) {
    try {
      const m = applyEdit(base, { type: "setShape", shape, side: "S", depth }).model, bad = problemsOf(brief, m);
      if (!bad.length) return m;
      last = bad[0];
    } catch (e) { last = e instanceof Error ? e.message : last; }
  }
  throw new Error(`A ${shape} outline does not fit this brief. ${last}`);
}

/** Builds one alternative again from its key. The same brief and key always give the same plan. */
export function buildAlternative(brief: Brief, key: string): BuildingModel {
  const k = parseKey(key);
  if (!k) throw new Error("That layout is not one of the options.");
  return shaped(brief, generateModel(brief, k.kind, k.variant), k.shape);
}

/** The name of one alternative on its own, for example to label a saved design. */
export const alternativeName = (brief: Brief, key: string, model: BuildingModel) => describe([read(brief, model, parseKey(key)?.shape ?? "straight")])[0];

export interface Metrics {
  /** Rooms people use, in m², on all floors. Corridors, stairs, lifts, halls and lobbies are left out. */
  netArea: number;
  /** All rooms and circulation, in m², on all floors. */
  grossArea: number;
  /** Share of the gross area that is circulation, 0 to 1. */
  circulation: number;
  width: number;
  depth: number;
  /** Long side divided by short side of the ground floor. */
  aspect: number;
  /** Ground floor area stepped in from the outline, in m², and the share of the bounding box it takes. */
  stepped: number;
  /** Ground floor outside wall in metres, including walls that face a courtyard or a recess. */
  wall: number;
  /** Usable ground floor rooms that have outside walls on two or more sides, and how many usable rooms there are. */
  twoSided: number;
  groundRooms: number;
  shape: Shape;
  courtyard: boolean;
  /** Null when the plot size is not known. */
  fitsPlot: boolean | null;
}

const usable = (r: Room) => r.role === "room" && r.category !== "circulation";
function measure(m: BuildingModel, shape: Shape, site?: Site): Metrics {
  const ground = m.levels.find((l) => l.index === 0) ?? m.levels[0], ix = indexModel(m), rooms = ix.byLevel.get(ground.id)!;
  const gross = m.rooms.reduce((n, r) => n + area(r), 0), net = m.rooms.filter(usable).reduce((n, r) => n + area(r), 0);
  const wall = wallLines(m, ix, ground).outside.reduce((n, w) => n + segmentLength(w.seg), 0);
  const stepped = rooms.reduce((n, r) => { const c = r.open ? recess(r) : null; return n + (c ? c.w * c.d : 0); }, 0);
  const sides = (r: Room) => FACES.filter((f) => outsideWall(r, ground, f)).length;
  const wide = Math.max(...m.levels.map((l) => l.width)), deep = Math.max(...m.levels.map((l) => l.depth));
  const plot = site && site.plotWidth && site.plotDepth ? site.plotWidth >= wide && site.plotDepth >= deep : null;
  return {
    netArea: round(net, 1), grossArea: round(gross, 1), circulation: round(1 - net / gross, 3), width: ground.width, depth: ground.depth,
    aspect: round(Math.max(ground.width, ground.depth) / Math.min(ground.width, ground.depth), 2), stepped: round(stepped, 1), wall: round(wall, 1),
    twoSided: rooms.filter((r) => usable(r) && sides(r) >= 2).length, groundRooms: rooms.filter(usable).length, shape, courtyard: !!m.courtyard, fitsPlot: plot,
  };
}

// ---- Measuring how different two plans are ---------------------------------

type Counts = Map<string, number>;
interface Features { adjacent: Counts; sameSide: Counts; aspect: number; stepShare: number; wallPerRoot: number; courtyard: boolean; circulation: number }
const cache = new WeakMap<BuildingModel, Features>();

/** The kind of room, without numbers or the flat it belongs to: "Bedroom 2" becomes "Bedroom". */
const label = (r: Room) => r.name.replace(/\s*\(.*?\)/g, "").replace(/\s*\d+/g, "").replace(/ lobby$/, "").trim();
const rootOf = (rooms: Map<string, Room>, r: Room) => { let at = r; for (let i = 0; i < 6 && at.within; i++) at = rooms.get(at.within) ?? at; return at; };
const bump = (c: Counts, a: string, b: string) => { const k = a < b ? `${a}|${b}` : `${b}|${a}`; c.set(k, (c.get(k) ?? 0) + 1); };
/** Compares two bags of pairs: 0 when they match, 1 when they share nothing. */
function bagDistance(a: Counts, b: Counts) {
  let lo = 0, hi = 0;
  for (const k of new Set([...a.keys(), ...b.keys()])) { const x = a.get(k) ?? 0, y = b.get(k) ?? 0; lo += Math.min(x, y); hi += Math.max(x, y); }
  return hi ? 1 - lo / hi : 0;
}

function featuresOf(m: BuildingModel): Features {
  const hit = cache.get(m); if (hit) return hit;
  const ix = indexModel(m), adjacent: Counts = new Map(), sameSide: Counts = new Map();
  for (const level of m.levels) {
    const rooms = ix.byLevel.get(level.id)!, cells = new Map<string, Room[]>();
    for (const r of rooms) { const key = r.unit ?? rootOf(ix.rooms, r).id; cells.set(key, [...(cells.get(key) ?? []), r]); }
    const corridors = rooms.filter((r) => r.role === "corridor");
    // Which side of which corridor a room or flat opens onto. Two groups on the same side stay on the same side when the plan is mirrored.
    const sides = [...cells.entries()].filter(([, g]) => g.some((r) => r.role !== "corridor")).map(([key, g]) => {
      let side = "inner", best = 0;
      for (const r of g) for (const c of corridors) {
        const s = sharedWall(r, c), len = s ? segmentLength(s) : 0;
        if (s && len > best) { best = len; side = `${c.id}:${isHorizontal(s) ? (r.y < c.y ? "up" : "down") : r.x < c.x ? "left" : "right"}`; }
      }
      return { key, side, name: label(g[0]).split(":")[0] };
    });
    sides.forEach((a, i) => { for (const b of sides.slice(i + 1)) if (a.side === b.side) bump(sameSide, a.name, b.name); });
    rooms.forEach((a, i) => {
      if (a.role === "corridor") return;
      for (const b of rooms.slice(i + 1)) {
        if (b.role === "corridor" || (a.unit ?? rootOf(ix.rooms, a).id) === (b.unit ?? rootOf(ix.rooms, b).id)) continue;
        const s = sharedWall(a, b);
        if (s && segmentLength(s) >= 0.9) bump(adjacent, label(a), label(b));
      }
    });
  }
  const g = m.levels.find((l) => l.index === 0) ?? m.levels[0], rooms = ix.byLevel.get(g.id)!;
  const stepped = rooms.reduce((n, r) => { const c = r.open ? recess(r) : null; return n + (c ? c.w * c.d : 0); }, 0);
  const wall = wallLines(m, ix, g).outside.reduce((n, w) => n + segmentLength(w.seg), 0);
  const all = m.rooms.reduce((n, r) => n + area(r), 0), net = m.rooms.filter(usable).reduce((n, r) => n + area(r), 0);
  const f = { adjacent, sameSide, aspect: Math.max(g.width, g.depth) / Math.min(g.width, g.depth), stepShare: stepped / (g.width * g.depth), wallPerRoot: wall / Math.sqrt(g.width * g.depth), courtyard: !!m.courtyard, circulation: 1 - net / all };
  cache.set(m, f);
  return f;
}

/** How different two plans are, from 0 (same plan, or the same plan mirrored) to 1.
 *  Adjacency 35%, sides of the corridor 30%, outline 20%, circulation share 15%. */
export function diversity(a: BuildingModel, b: BuildingModel): number {
  const x = featuresOf(a), y = featuresOf(b), cap = (v: number) => Math.min(1, v);
  const outline = (cap(Math.abs(Math.log(x.aspect / y.aspect)) / Math.log(2)) + cap(Math.abs(x.stepShare - y.stepShare) / 0.15) + cap(Math.abs(x.wallPerRoot - y.wallPerRoot) / (0.25 * Math.max(x.wallPerRoot, y.wallPerRoot))) + Number(x.courtyard !== y.courtyard)) / 4;
  return round(0.35 * bagDistance(x.adjacent, y.adjacent) + 0.3 * bagDistance(x.sameSide, y.sameSide) + 0.2 * outline + 0.15 * cap(Math.abs(x.circulation - y.circulation) / 0.1), 4);
}

// ---- Choosing and describing ------------------------------------------------

export interface Alternative { key: string; name: string; summary: string; model: BuildingModel; metrics: Metrics; differences: string[] }
export interface Alternatives {
  alternatives: Alternative[];
  /** Set when fewer than three different plans meet the brief. Says why and what to change. */
  shortfall: string | null;
  /** Plans generated, and how many of them meet the brief. */
  considered: number;
  feasible: number;
}
interface Candidate { key: string; model: BuildingModel; shape: Shape }

const signature = (m: BuildingModel) => JSON.stringify(m.rooms.map((r) => [r.levelId, r.name, r.x, r.y, r.w, r.d, r.setback]));

/** The keys of the alternatives offered for this brief. */
export const alternativeKeys = (brief: Brief) => generateAlternatives(brief).alternatives.map((a) => a.key);

const MAIN: { categories: Room["category"][]; noun: string }[] = [
  { categories: ["sleeping"], noun: "Bedrooms" }, { categories: ["dwelling"], noun: "Flats" }, { categories: ["teaching"], noun: "Classrooms" },
  { categories: ["care"], noun: "Clinical rooms" }, { categories: ["retail"], noun: "Shops" }, { categories: ["assembly"], noun: "Large halls" }, { categories: ["work"], noun: "Workrooms" },
];
const zone = (r: Room) => (r.strip === "S" ? "front" : r.strip.startsWith("N") ? "back" : r.strip === "W" || r.strip === "E" ? "side" : "end");
interface Read { lead: string; kitchen: string | null; entrance: string; outline: string; party: string | null; core: string | null }

/** Reads the plan features that the name and the comparison are built from. */
function read(brief: Brief, m: BuildingModel, shape: Shape): Read {
  const flats = m.rooms.some((r) => r.unit), main = flats ? MAIN[1] : MAIN.find((g) => m.rooms.some((r) => g.categories.includes(r.category) && r.role === "room"));
  const noun = main ? (brief.buildingType === "hotel" && main.noun === "Bedrooms" ? "Guest rooms" : main.noun) : "Rooms";
  const mine = m.rooms.filter((r) => (flats ? !!r.unit : main?.categories.includes(r.category) && r.role === "room")), total = mine.reduce((n, r) => n + area(r), 0) || 1;
  const by = new Map<string, number>(); for (const r of mine) by.set(zone(r), (by.get(zone(r)) ?? 0) + area(r));
  const [top, share] = [...by.entries()].sort((p, q) => q[1] - p[1])[0] ?? ["", 0];
  const where = !top ? "" : share / total < 0.65 ? "on both sides of the corridor" : { front: "at the front", back: "at the back", side: "in the side wings", end: "at one end" }[top];
  const ix = indexModel(m), ground = m.levels.find((l) => l.index === 0)!, g = ix.byLevel.get(ground.id)!;
  const kitchen = g.find((r) => r.category === "kitchen" && !r.unit), living = g.filter((r) => r.category === "living" && !r.unit);
  const linked = kitchen && living.find((l) => { const s = sharedWall(kitchen, l); return s && segmentLength(s) >= 0.9; });
  const plain = (r: Room) => label(r).toLowerCase();
  // Which rooms of a flat touch a neighbouring flat or the stair: bedrooms against a shared wall or the stair are noisier than bedrooms at the far end.
  const touch = { bedroom: 0, living: 0, mixed: 0 }, stairSide = { bedroom: 0, living: 0 };
  for (const l of m.levels) {
    const rooms = ix.byLevel.get(l.id)!, rs = rooms.filter((r) => r.unit && (r.category === "sleeping" || r.category === "living")), cores = rooms.filter((r) => r.role === "stair" || r.role === "lift");
    rs.forEach((a, i) => {
      for (const b of rs.slice(i + 1)) { const s = a.unit !== b.unit && sharedWall(a, b); if (s && segmentLength(s) >= 0.9) touch[a.category === b.category ? (a.category === "sleeping" ? "bedroom" : "living") : "mixed"]++; }
      if (cores.some((c) => { const s = sharedWall(a, c); return s && segmentLength(s) >= 0.9; })) stairSide[a.category === "sleeping" ? "bedroom" : "living"]++;
    });
  }
  const worst = Object.entries(touch).sort((p, q) => q[1] - p[1])[0] as [keyof typeof touch, number];
  const party = !flats ? null : worst[1] ? { bedroom: "bedrooms share walls with the next flat", living: "living rooms share walls with the next flat", mixed: "a bedroom shares a wall with the next flat's living room" }[worst[0]]
    : stairSide.bedroom + stairSide.living ? (stairSide.bedroom >= stairSide.living ? "bedrooms are against the stair and lift" : "living rooms are against the stair and lift") : "no flat room touches the stair";
  const door = g.find((r) => r.role === "entrance"), stairs = g.filter((r) => r.role === "stair");
  const at = (r: Room) => (r.x + r.w / 2) / ground.width, third = (v: number) => (v < 0.34 ? "left" : v > 0.66 ? "right" : "middle");
  // Left and right are as seen from the street, looking at the front of the building.
  const byStair = door && stairs.length && stairs.some((s) => sharedWall(door, s)) ? ", next to the stair" : door && stairs.length ? ", away from the stair" : "";
  const where2 = door ? `Entrance at the ${third(at(door))} of the front${byStair}` : "Entrance on the front";
  const core = stairs.length ? (stairs.length > 1 ? "Stairs at both ends" : `Stair at the ${third(at(stairs[0]))} ${third(at(stairs[0])) === "middle" ? "of the plan" : "end"}`) : null;  const outline = m.courtyard ? "around a courtyard" : shape !== "straight" ? `${shape === "stepped" ? "stepped" : `${shape}-shaped`} outline` : "straight outline";
  return { lead: `${noun} ${where}`.trim(), kitchen: kitchen && living.length ? `${plain(kitchen)} ${linked ? "next to" : "apart from"} the ${plain(linked ?? living[0])}` : null, entrance: where2, outline, party, core };
}

const describe = (reads: Read[]) => {
  const names = reads.map((r) => `${r.lead}, ${r.outline}`);
  const more: ((r: Read) => string | null)[] = [(r) => r.kitchen, (r) => r.party, (r) => r.core?.toLowerCase() ?? null, (r) => r.entrance.toLowerCase()];
  return names.map((n, i) => {
    if (names.filter((x) => x === n).length < 2) return n;
    for (const f of more) { const extra = f(reads[i]); if (extra && reads.every((r, j) => j === i || f(r) !== extra || `${r.lead}, ${r.outline}` !== n)) return `${n}, ${extra}`; }
    return `${n} (${String.fromCharCode(65 + i)})`;
  });
};

const pct = (v: number) => `${Math.round(v * 100)}%`, sq = (v: number) => `${Math.round(v)} m²`, metres = (v: number) => `${Math.round(v)} m`;
function summaryOf(m: BuildingModel, x: Metrics, r: Read) {
  const bits = [
    `${sq(x.netArea)} of usable rooms on ${m.levels.length} ${m.levels.length === 1 ? "floor" : "floors"}, with ${pct(x.circulation)} of the floor area used for corridors, stairs and halls.`,
    `The ground floor is ${x.width.toFixed(1)} × ${x.depth.toFixed(1)} m with ${metres(x.wall)} of outside wall, and ${x.twoSided} of its ${x.groundRooms} rooms have outside walls on two sides.`,
    [r.kitchen, r.party, r.core, r.entrance].filter((s): s is string => !!s).map((s) => `${s[0].toUpperCase()}${s.slice(1)}.`).join(" "),
    x.stepped > 0.5 ? `The outline steps in over ${sq(x.stepped)} of the ground floor.` : "",
    x.fitsPlot === false ? "This footprint is larger than the plot size you gave." : "",
  ];
  return bits.filter(Boolean).join(" ");
}

/** What is different about each plan compared with the other two, from measured numbers. */
function compare(list: { name: string; x: Metrics; r: Read }[]): string[][] {
  const out = list.map(() => [] as string[]);
  if (list.length < 2) return out;
  const rows: { label: [string, string]; of: (x: Metrics) => number; show: (v: number) => string; spread: number }[] = [
    { label: ["Most usable room area", "Least usable room area"], of: (x) => x.netArea, show: sq, spread: 0.03 },
    { label: ["Most circulation", "Least circulation"], of: (x) => x.circulation, show: pct, spread: 0.15 },
    { label: ["Longest outside wall", "Shortest outside wall"], of: (x) => x.wall, show: metres, spread: 0.05 },
    { label: ["Covers the most ground", "Covers the least ground"], of: (x) => x.width * x.depth, show: sq, spread: 0.05 },
  ];
  for (const row of rows) {
    const v = list.map((l) => row.of(l.x)), hi = Math.max(...v), lo = Math.min(...v);
    if (hi <= 0 || (hi - lo) / hi < row.spread) continue;
    const say = (i: number, text: string) => out[i].push(`${text}: ${row.show(v[i])} (${v.filter((_, j) => j !== i).map(row.show).join(" and ")} in the other${list.length > 2 ? "s" : ""}).`);
    if (v.filter((n) => n === hi).length === 1) say(v.indexOf(hi), row.label[0]);
    if (v.filter((n) => n === lo).length === 1) say(v.indexOf(lo), row.label[1]);
  }
  const traits: [string, (r: Read) => string | null][] = [["Rooms", (r) => r.lead], ["Kitchen", (r) => r.kitchen], ["Party", (r) => r.party], ["Core", (r) => r.core], ["Entry", (r) => r.entrance]];
  for (const [, f] of traits) list.forEach((l, i) => {
    const mine = f(l.r), others = list.filter((_, j) => j !== i).map((o) => f(o.r));
    if (mine && others.some((o) => o && o !== mine)) out[i].push(`${mine[0].toUpperCase()}${mine.slice(1)}. The other${list.length > 2 ? "s have" : " has"}: ${[...new Set(others.filter(Boolean))].join("; ").toLowerCase()}.`);
  });
  return out;
}

/** Up to three plans that meet the brief and differ from each other by at least MIN_DIVERSITY. */
export function generateAlternatives(brief: Brief, site?: Site): Alternatives {
  const pool: Candidate[] = [], seen = new Set<string>(), errors = new Map<string, { n: number; text: string }>();
  let considered = 0;
  const note = (why: string) => { const k = why.replace(/\d+(\.\d+)?/g, "#"); errors.set(k, { n: (errors.get(k)?.n ?? 0) + 1, text: errors.get(k)?.text ?? why }); };
  for (const kind of KINDS) for (let v = 0; v < variantsFor(brief); v++) {
    let base: BuildingModel;
    try { base = generateModel(brief, kind, v); } catch (e) { considered += SHAPES.length; note(e instanceof Error ? e.message : "No plan could be made."); continue; }
    for (const shape of SHAPES) {
      considered++;
      try {
        const model = shaped(brief, base, shape), sig = signature(model);
        if (!seen.has(sig)) { seen.add(sig); pool.push({ key: keyOf(kind, v, shape), model, shape }); }
      } catch (e) { note(e instanceof Error ? e.message : "The plan does not fit."); }
    }
  }
  const net = (c: Candidate) => c.model.rooms.filter(usable).reduce((n, r) => n + area(r), 0), least = Math.min(...pool.map(net));
  const fair = pool.filter((c) => net(c) <= least * OVERSIZE + 1e-9);
  const chosen: Candidate[] = fair.slice(0, 1);
  while (chosen.length < 3 && fair.length) {
    let best: Candidate | null = null, far = -1;
    for (const c of fair) {
      if (chosen.includes(c)) continue;
      const d = Math.min(...chosen.map((o) => diversity(c.model, o.model)));
      if (d > far + 1e-9) { far = d; best = c; }
    }
    if (!best || far < MIN_DIVERSITY) break;
    chosen.push(best);
  }
  const metrics = chosen.map((c) => measure(c.model, c.shape, site)), reads = chosen.map((c) => read(brief, c.model, c.shape));
  const names = describe(reads), diffs = compare(chosen.map((_, i) => ({ name: names[i], x: metrics[i], r: reads[i] })));
  const alternatives = chosen.map((c, i) => ({ key: c.key, name: names[i], summary: summaryOf(c.model, metrics[i], reads[i]), model: c.model, metrics: metrics[i], differences: diffs[i] }));
  let shortfall: string | null = null;
  if (alternatives.length < 3) {
    const top = [...errors.values()].sort((a, b) => b.n - a.n)[0]?.text.replace(/^(This arrangement|A \w+ outline) does not (meet|fit) (the|this) brief\.\s*/, "");
    shortfall = !pool.length
      ? `No layout meets this brief${top ? `. The most common problem: ${top}` : "."} Lower the requested size of the room named, move a room to another floor, or add a floor.`
      : `Only ${alternatives.length} materially different ${alternatives.length === 1 ? "layout meets" : "layouts meet"} this brief. ${pool.length} of ${considered} plans tried kept every room close to its requested size. ${fair.length < pool.length ? `${pool.length - fair.length} of those were left out because they add much more floor area than the smallest. ` : ""}The rest repeat the same room relationships. Rooms that must sit on one floor or by the stair leave little freedom. Allow some rooms on any floor, reduce the number of rooms per floor, or add a floor to get a third.`;
  }  return { alternatives, shortfall, considered, feasible: pool.length };
}
