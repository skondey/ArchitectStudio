// Turns the building model into simple boxes, roofs and planting for the 3D
// view. Walls are split around the same doors and windows that the plans and
// elevations use. Frames, railings, planting and furniture are illustration.
import { cell, EPS, indexModel, isHorizontal, openingSegment, recess, sharedWall } from "@/model/geometry";
import type { BuildingModel, Level, Room } from "@/model/schema";
import { eaves, frontGable, leanTos, pitched, roofRise, wallLines } from "./drawings";
import { furnish, type FurnitureKind } from "./furniture";

export type Material = "outer" | "outerAlt" | "timber" | "inner" | "slab" | "wet" | "glass" | "roof" | "green" | "parking" | "terrace" | "trim" | "frame" | "door" | "stone" | "path" | "car" | "tyre" | FurnitureKind;
/** Centre-free box: x east, y south, z up, all in metres. */
export interface Box { x: number; y: number; z: number; w: number; d: number; h: number; m: Material }
type Rect = { x: number; y: number; w: number; d: number };

/** Four strips along the edge of a rectangle. Positive "out" hangs over the edge. */
const edge = (r: Rect, t: number, out: number): Rect[] => {
  const x = r.x - out, y = r.y - out, w = r.w + 2 * out, d = r.d + 2 * out;
  return [{ x, y, w, d: t }, { x, y: y + d - t, w, d: t }, { x, y: y + t, w: t, d: d - 2 * t }, { x: x + w - t, y: y + t, w: t, d: d - 2 * t }];
};
const sorted = (model: BuildingModel) => [...model.levels].sort((a, b) => a.index - b.index);

/** With "open" set, the roof and ceiling of the highest floor shown are left off. */
export function solids(model: BuildingModel, topIndex: number, open = false): Box[] {
  const ix = indexModel(model), out: Box[] = [], levels = sorted(model), shown = levels.filter((l) => l.index <= topIndex);
  const cut = open || shown.length < levels.length, sloped = pitched(model), fine = model.openings.length < 2500, top = levels.at(-1)!;
  const at = new Map<string, { a: number; b: number; lo: number; hi: number; glass: boolean; outside: boolean; passage: boolean }[]>();
  const key = (level: string, horizontal: boolean, fixed: number) => `${level}|${horizontal ? "h" : "v"}|${fixed.toFixed(2)}`;
  const box = (r: Rect, z: number, h: number, m: Material) => { if (r.w > EPS && r.d > EPS && h > EPS) out.push({ x: r.x, y: r.y, w: r.w, d: r.d, z, h, m }); };
  for (const o of model.openings) {
    const g = openingSegment(model, ix, o); if (!g) continue;
    const h = isHorizontal(g), k = key(o.levelId, h, h ? g.y1 : g.x1);
    at.set(k, [...(at.get(k) ?? []), { a: h ? g.x1 : g.y1, b: h ? g.x2 : g.y2, lo: o.sill, hi: o.sill + o.height, glass: o.kind === "window", outside: o.other === "court" || o.other.startsWith("out:"), passage: o.kind === "passage" }]);
  }
  for (const l of shown) {
    const next = levels[levels.indexOf(l) + 1], last = l === shown.at(-1), H = open && last ? Math.min(1.5, l.height) : l.height - 0.02, rooms = ix.byLevel.get(l.id)!, lid = !(cut && last);
    for (const r of rooms) {
      const c = cell(r), porch = recess(r);
      if (r.role !== "stair" && r.role !== "lift") box(r, l.elevation - 0.25, 0.25, r.category === "wet" ? "wet" : "slab");
      if (r.role === "stair") stairs(r, l, last ? H : l.height, !next, box);
      if (porch) { box(porch, l.elevation - 0.25, 0.23, "terrace"); outsideRoom(r, porch, rooms, l, H, box, model.levels.length > 5); }
      // Roof over any part of this floor that has nothing above it.
      const from = next ? Math.max(c.x, next.width) : c.x;
      if (lid && l.index >= 0) box({ ...c, x: from, w: c.x + c.w - from }, l.elevation + l.height - 0.02, 0.3, sloped ? "trim" : "roof");
    }
    // A flat roof ends in a low wall with a coping; a pitched roof has eaves.
    const bare = next ? { x: next.width, y: 0, w: l.width - next.width, d: l.depth } : { x: 0, y: 0, w: l.width, d: l.depth };
    if (lid && l.index >= 0 && bare.w > 0.3) {
      const z = l.elevation + l.height;
      if (sloped) for (const e of edge(bare, 0.62, eaves)) { if (!next || e.x + e.w > bare.x + 0.05) { const x = next ? Math.max(e.x, bare.x) : e.x; box({ ...e, x, w: e.x + e.w - x }, z - 0.06, 0.18, "trim"); } }
      else for (const c of [bare, ...(!next && model.courtyard ? [model.courtyard] : [])]) {
        const inward = c === model.courtyard ? 0.24 : 0;
        edge(c, 0.24, inward).forEach((e, i) => { if (next && i === 2) return; box(e, z, 0.4, l.index ? "outerAlt" : "outer"); box({ x: e.x - 0.05, y: e.y - 0.05, w: e.w + 0.1, d: e.d + 0.1 }, z + 0.4, 0.07, "trim"); });
      }
    }
    const walls = wallLines(model, ix, l), stepped = new Map(rooms.flatMap((r) => { const p = recess(r); return p ? [[r.id, p] as const] : []; }));
    for (const [list, t, base] of [[walls.outside, 0.24, l.index > 0 ? "outerAlt" : "outer"], [walls.inside, 0.1, "inner"]] as const) for (const { a: owner, seg } of list) {
      const h = isHorizontal(seg), fixed = h ? seg.y1 : seg.x1, a = Math.min(h ? seg.x1 : seg.y1, h ? seg.x2 : seg.y2), b = Math.max(h ? seg.x1 : seg.y1, h ? seg.x2 : seg.y2), outer = t > 0.2;
      const p0 = stepped.get(owner), sheltered = outer && h && p0 && (Math.abs(p0.y - fixed) < EPS || Math.abs(p0.y + p0.d - fixed) < EPS), m: Material = sheltered ? "timber" : base;
      const put = (p: number, q: number, lo: number, hi: number, mat: Material, thick: number = t) => { if (q - p > EPS && hi - lo > EPS) out.push(h ? { x: p, y: fixed - thick / 2, z: l.elevation + lo, w: q - p, d: thick, h: hi - lo, m: mat } : { x: fixed - thick / 2, y: p, z: l.elevation + lo, w: thick, d: q - p, h: hi - lo, m: mat }); };
      const plinth = (p: number, q: number) => { if (outer && l.index === 0 && !sheltered) put(p, q, -0.2, 0.35, "stone", t + 0.08); };
      let p = a;
      for (const o of (at.get(key(l.id, h, fixed)) ?? []).filter((o) => o.a >= a - EPS && o.b <= b + EPS).sort((x, y) => x.a - y.a)) {
        const hi = Math.min(o.hi, H);
        put(p, o.a, 0, H, m); plinth(p, o.a); put(o.a, o.b, 0, o.lo, m); if (o.lo > 0.35) plinth(o.a, o.b); put(o.a, o.b, hi, H, m); if (o.glass) put(o.a, o.b, o.lo, hi, "glass", 0.05);
        if (o.outside && fine && hi - o.lo > 0.2) {
          const f = 0.07, T = 0.14, panes = o.glass ? Math.max(1, Math.round((o.b - o.a) / 1.05)) : 1;
          put(o.a, o.b, hi - f, hi, "frame", T); if (o.glass) put(o.a, o.b, o.lo, o.lo + f, "frame", T);
          for (let i = 0; i <= panes; i++) { const c = Math.min(Math.max(o.a + (i * (o.b - o.a)) / panes, o.a + f / 2), o.b - f / 2); put(c - f / 2, c + f / 2, o.lo, hi, "frame", T); }
          if (o.glass && o.lo > 0.3) put(o.a - 0.06, o.b + 0.06, o.lo - 0.07, o.lo, "trim", t + 0.12);
          if (!o.glass && !o.passage) put(o.a + f, o.b - f, 0.02, hi - f, "door", 0.08);
        }
        p = Math.max(p, o.b);
      }
      put(p, b, 0, H, m); plinth(p, b);
    }
    // Furniture is drawn where it can be seen without slowing down large towers.
    if ((last && cut) || model.rooms.length < 60) for (const f of furnish(model, ix, l)) out.push({ x: f.x, y: f.y, z: l.elevation + f.z, w: f.w, d: f.d, h: f.h, m: f.kind });
  }
  if (topIndex >= 0) {
    for (const o of model.outside) { box(o, -0.2, 0.22, o.kind === "terrace" ? "terrace" : "parking"); if (o.kind === "terrace") terraceSet(o, box); }
    if (model.courtyard) box(model.courtyard, -0.25, 0.25, "green");
    grounds(model, ix.byLevel.get(levels.find((l) => l.index === 0)!.id)!, box);
    const door = model.rooms.find((r) => r.role === "entrance"), g = levels.find((l) => l.index === 0)!;
    // A slim canopy marks the way in when no pitched roof does it.
    if (door && !sloped && !(cut && shown.at(-1) === g)) box({ x: door.x - 0.2, y: g.depth - 0.1, w: door.w + 0.4, d: 1.3 }, Math.min(2.75, g.height - 0.3), 0.16, "trim");
  }
  if (!cut && sloped) { const f = frontGable(model); if (f) box({ x: f.x - 0.3, y: top.depth, w: f.w + 0.6, d: eaves }, top.elevation + top.height - 0.06, 0.18, "trim"); }
  return out;
}

/** Posts and, above ground, a railing along the open edge of a porch or balcony. */
function outsideRoom(r: Room, p: Rect, rooms: Room[], l: Level, H: number, box: (r: Rect, z: number, h: number, m: Material) => void, glassy: boolean) {
  const south = r.strip === "S", y = south ? p.y + p.d - 0.2 : p.y + 0.02, z = l.elevation;
  const closed = (x: number) => rooms.some((o) => { if (o === r) return false; const s = sharedWall(o, p); return s && !isHorizontal(s) && Math.abs(s.x1 - x) < EPS; });
  const joined = (x: number) => rooms.some((o) => { const q = o !== r && recess(o); return q && Math.abs(q.x + q.w - x) < EPS && Math.abs(q.y - p.y) < 1; });
  const left = closed(p.x), right = closed(p.x + p.w), n = Math.max(1, Math.round(p.w / 3.2));
  for (let i = 0; i <= n; i++) { if ((i === 0 && (left || joined(p.x))) || (i === n && right)) continue; box({ x: Math.min(Math.max(p.x + (i * p.w) / n - 0.09, p.x + 0.02), p.x + p.w - 0.2), y, w: 0.18, d: 0.18 }, z, H, "trim"); }
  if (l.index < 1) return;
  const rail = (q: Rect) => {
    const along = q.w > q.d, len = along ? q.w : q.d;
    box(q, z + 1.02, 0.06, "frame");
    if (glassy) box(along ? { ...q, y: q.y + 0.02, d: 0.03 } : { ...q, x: q.x + 0.02, w: 0.03 }, z + 0.05, 0.95, "glass");
    else for (let k = 0, c = Math.round(len / 0.14); k <= c; k++) box(along ? { x: q.x + (k * (len - 0.03)) / c, y: q.y + 0.015, w: 0.03, d: 0.03 } : { x: q.x + 0.015, y: q.y + (k * (len - 0.03)) / c, w: 0.03, d: 0.03 }, z + 0.02, 1, "frame");
  };
  rail({ x: p.x, y: south ? p.y + p.d - 0.13 : p.y + 0.07, w: p.w, d: 0.06 });
  if (!left && p.x < EPS) rail({ x: 0.05, y: p.y, w: 0.06, d: p.d });
  if (!right && Math.abs(p.x + p.w - l.width) < EPS) rail({ x: l.width - 0.11, y: p.y, w: 0.06, d: p.d });
}

/** Solid steps along the longer side of the stair, and the floor under the lowest one. */
function stairs(r: Room, l: Level, H: number, highest: boolean, box: (r: Rect, z: number, h: number, m: Material) => void) {
  if (l.index === 0) box(r, -0.25, 0.25, "slab");
  if (highest) return;
  const alongX = r.w > r.d, run = (alongX ? r.w : r.d) - 1.1, n = Math.max(3, Math.round(l.height / 0.175)), across = Math.min(1.2, (alongX ? r.d : r.w) - 0.3);
  for (let i = 0; i < n; i++) { const h = ((i + 1) * l.height) / n, p = 1 + (i * run) / n, t = 0.22; if (h > H) break; box(alongX ? { x: r.x + p, y: r.y + 0.15, w: run / n + 0.02, d: across } : { x: r.x + 0.15, y: r.y + p, w: across, d: run / n + 0.02 }, l.elevation + Math.max(0, h - t), Math.min(t, h), "wood"); }
}

type Put = (r: Rect, z: number, h: number, m: Material) => void;
function terraceSet(o: Rect, box: Put) {
  if (o.w < 3 || o.d < 2.4) return;
  const x = o.x + o.w / 2, y = o.y + o.d / 2;
  box({ x: x - 0.8, y: y - 0.45, w: 1.6, d: 0.9 }, 0.68, 0.06, "wood"); box({ x: x - 0.6, y: y - 0.06, w: 1.2, d: 0.12 }, 0.02, 0.66, "wood");
  for (const q of [-0.55, 0.1]) for (const s of [-0.95, 0.5]) { box({ x: x + q, y: y + s, w: 0.45, d: 0.45 }, 0.02, 0.44, "fabric"); box({ x: x + q, y: s < 0 ? y + s : y + s + 0.38, w: 0.45, d: 0.07 }, 0.46, 0.42, "fabric"); }
}
/** Path to the front door, drive and a few parked cars for scale. */
function grounds(m: BuildingModel, rooms: Room[], box: Put) {
  const g = m.levels.find((l) => l.index === 0)!, door = rooms.find((r) => r.role === "entrance"), cars = m.outside.filter((o) => o.kind === "parking"), front = cars.filter((o) => o.y > g.depth).map((o) => o.y);
  if (door) { const w = Math.min(door.w - 0.3, door.w > 3.5 ? 2.6 : 1.5), c = door.x + door.w / 2; box({ x: c - w / 2, y: g.depth, w, d: Math.min(8, ...front.map((y) => y - g.depth)) }, -0.24, 0.2, "path"); }
  for (const o of cars) {
    if (o.y <= g.depth) box({ x: o.x, y: o.y + o.d, w: o.w, d: Math.max(0.1, g.depth + 8 - o.y - o.d) }, -0.24, 0.2, "parking");
    const lot = m.outside.length && o.w / 2.6, perRow = Math.max(1, Math.round(lot || 1));
    for (let i = 0; i < perRow; i++) {
      box({ x: o.x + i * 2.6 - 0.05, y: o.y, w: 0.1, d: Math.min(5.5, o.d) }, 0.02, 0.012, "white");
      if (i % 3 !== 0 || i > 24) continue;
      const x = o.x + i * 2.6 + 0.4, y = o.y + 0.6;
      box({ x, y, w: 1.8, d: 4.3 }, 0.32, 0.55, "car"); box({ x: x + 0.12, y: y + 0.95, w: 1.56, d: 2.3 }, 0.87, 0.5, "tyre"); box({ x: x + 0.16, y: y + 1.15, w: 1.48, d: 1.9 }, 1.37, 0.05, "car");
      for (const q of [0.6, 3.1]) box({ x: x - 0.03, y: y + q, w: 1.86, d: 0.62 }, 0.03, 0.55, "tyre");
    }
  }
}

export { planting, type Plant } from "./planting";
type P3 = [number, number, number];
/** Pitched roof surfaces and gable walls as triangles. Empty for flat roofs or when floors are hidden. */
export function pitchedRoof(model: BuildingModel, topIndex: number): { roof: number[]; wall: number[] } {
  const levels = sorted(model), top = levels.at(-1)!, roof: P3[] = [], wall: P3[] = [];
  if (!pitched(model) || topIndex < top.index) return { roof: [], wall: [] };
  const o = eaves, z = top.elevation + top.height + 0.12, rise = roofRise(model), r = z + rise, W = top.width, D = top.depth, c = model.courtyard;
  const quad = (a: P3, b: P3, d: P3, e: P3) => roof.push(a, b, d, a, d, e);
  if (c) {
    // Four wings around the court, joined at the corners.
    const i = 0.3, out: P3[] = [[-o, -o, z], [W + o, -o, z], [W + o, D + o, z], [-o, D + o, z]], inn: P3[] = [[c.x + i, c.y + i, z], [c.x + c.w - i, c.y + i, z], [c.x + c.w - i, c.y + c.d - i, z], [c.x + i, c.y + c.d - i, z]];
    const mid: P3[] = [[c.x / 2, c.y / 2, r], [(W + c.x + c.w) / 2, c.y / 2, r], [(W + c.x + c.w) / 2, (D + c.y + c.d) / 2, r], [c.x / 2, (D + c.y + c.d) / 2, r]];
    for (let k = 0; k < 4; k++) { const n = (k + 1) % 4; quad(out[k], out[n], mid[n], mid[k]); quad(mid[k], mid[n], inn[n], inn[k]); }
  } else {
    const hip = model.roof === "hip", i = hip ? Math.min(D, W) / 2 : -o;
    const A: P3 = [-o, -o, z], B: P3 = [W + o, -o, z], C: P3 = [W + o, D + o, z], E: P3 = [-o, D + o, z], P: P3 = [i, D / 2, r], Q: P3 = [W - i, D / 2, r];
    quad(A, B, Q, P); quad(C, E, P, Q);
    if (hip) roof.push(E, A, P, B, C, Q); else wall.push([0, 0, z], [0, D, z], [0, D / 2, r - 0.1], [W, 0, z], [W, D, z], [W, D / 2, r - 0.1]);
    const f = frontGable(model);
    if (f) {
      const x0 = f.x - 0.3, x1 = f.x + f.w + 0.3, xm = f.x + f.w / 2, y1 = D + o, R = z + f.rise;
      // Stops where it meets the slope of the main roof.
      const back = y1 - (f.rise / rise) * (D / 2 + o);
      quad([x0, y1, z], [x0, y1 - 0.02, z], [xm, back, R], [xm, y1, R]); quad([x1, y1 - 0.02, z], [x1, y1, z], [xm, y1, R], [xm, back, R]);
      wall.push([f.x - 0.1, D + 0.12, z - 0.1], [f.x + f.w + 0.1, D + 0.12, z - 0.1], [xm, D + 0.12, R - 0.08]);
    }
    for (const t of leanTos(model)) {
      const Z = t.z + 0.12, a: P3 = [t.x, -o, Z], b: P3 = [t.x + t.w + o, -o, Z], d: P3 = [t.x + t.w + o, D + o, Z], e: P3 = [t.x, D + o, Z], n = Math.min(t.w, D / 2.2), p: P3 = [t.x, n, Z + t.rise], q: P3 = [t.x, D - n, Z + t.rise];
      quad(b, d, q, p); roof.push(a, b, p, d, e, q);
    }
  }
  return { roof: roof.flat(), wall: wall.flat() };
}
