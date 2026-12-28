// Turns the building model into simple boxes for the 3D view. Walls are split
// around the same doors and windows that the plans and elevations use.
import { EPS, indexModel, isHorizontal, openingSegment } from "@/model/geometry";
import type { BuildingModel } from "@/model/schema";
import { roofRise, wallLines } from "./drawings";

export type Material = "outer" | "outerAlt" | "inner" | "slab" | "wet" | "glass" | "roof" | "green" | "parking" | "terrace";
/** Centre-free box: x east, y south, z up, all in metres. */
export interface Box { x: number; y: number; z: number; w: number; d: number; h: number; m: Material }

export function solids(model: BuildingModel, topIndex: number): Box[] {
  const ix = indexModel(model), out: Box[] = [], levels = [...model.levels].sort((a, b) => a.index - b.index), shown = levels.filter((l) => l.index <= topIndex);
  const cut = shown.length < levels.length;
  const at = new Map<string, { a: number; b: number; lo: number; hi: number; glass: boolean }[]>();
  const key = (level: string, horizontal: boolean, fixed: number) => `${level}|${horizontal ? "h" : "v"}|${fixed.toFixed(2)}`;
  for (const o of model.openings) {
    const g = openingSegment(model, ix, o); if (!g) continue;
    const h = isHorizontal(g), k = key(o.levelId, h, h ? g.y1 : g.x1);
    at.set(k, [...(at.get(k) ?? []), { a: h ? g.x1 : g.y1, b: h ? g.x2 : g.y2, lo: o.sill, hi: o.sill + o.height, glass: o.kind === "window" }]);
  }
  for (const l of shown) {
    const next = levels[levels.indexOf(l) + 1], last = l === shown.at(-1), H = l.height - 0.02;
    for (const r of ix.byLevel.get(l.id)!) {
      if (r.role !== "stair" && r.role !== "lift") out.push({ x: r.x, y: r.y, z: l.elevation - 0.25, w: r.w, d: r.d, h: 0.25, m: r.category === "wet" ? "wet" : "slab" });
      // Roof over any part of this floor that has nothing above it.
      const from = next ? Math.max(r.x, next.width) : r.x;
      if (!(cut && last) && (next || model.roof === "flat") && r.x + r.w - from > EPS && l.index >= 0) out.push({ x: from, y: r.y, z: l.elevation + l.height - 0.02, w: r.x + r.w - from, d: r.d, h: 0.3, m: "roof" });
    }
    const walls = wallLines(model, ix, l);
    for (const [list, t, m] of [[walls.outside, 0.24, l.index % 2 ? "outerAlt" : "outer"], [walls.inside, 0.1, "inner"]] as const) for (const { seg } of list) {
      const h = isHorizontal(seg), fixed = h ? seg.y1 : seg.x1, a = Math.min(h ? seg.x1 : seg.y1, h ? seg.x2 : seg.y2), b = Math.max(h ? seg.x1 : seg.y1, h ? seg.x2 : seg.y2);
      const put = (p: number, q: number, lo: number, hi: number, mat: Material, thick: number = t) => { if (q - p > EPS && hi - lo > EPS) out.push(h ? { x: p, y: fixed - thick / 2, z: l.elevation + lo, w: q - p, d: thick, h: hi - lo, m: mat } : { x: fixed - thick / 2, y: p, z: l.elevation + lo, w: thick, d: q - p, h: hi - lo, m: mat }); };
      let p = a;
      for (const o of (at.get(key(l.id, h, fixed)) ?? []).filter((o) => o.a >= a - EPS && o.b <= b + EPS).sort((x, y) => x.a - y.a)) {
        put(p, o.a, 0, H, m); put(o.a, o.b, 0, o.lo, m); put(o.a, o.b, Math.min(o.hi, H), H, m); if (o.glass) put(o.a, o.b, o.lo, Math.min(o.hi, H), "glass", 0.05); p = Math.max(p, o.b);
      }
      put(p, b, 0, H, m);
    }
  }
  if (topIndex >= 0) { for (const o of model.outside) out.push({ x: o.x, y: o.y, z: -0.08, w: o.w, d: o.d, h: 0.1, m: o.kind === "terrace" ? "terrace" : "parking" }); if (model.courtyard) { const c = model.courtyard; out.push({ x: c.x, y: c.y, z: -0.2, w: c.w, d: c.d, h: 0.2, m: "green" }); } }
  return out;
}
/** Corners of a pitched roof as triangles, or nothing for a flat roof or when floors are hidden. */
export function pitchedRoof(model: BuildingModel, topIndex: number): number[] {
  const top = model.levels.reduce((a, b) => (b.index > a.index ? b : a)); if (model.roof === "flat" || topIndex < top.index) return [];
  const o = 0.4, z = top.elevation + top.height, r = z + roofRise(model), W = top.width, D = top.depth, i = model.roof === "hip" ? Math.min(D, W) / 2 : -o;
  const A = [-o, -o, z], B = [W + o, -o, z], C = [W + o, D + o, z], E = [-o, D + o, z], P = [i, D / 2, r], Q = [W - i, D / 2, r];
  return [A, B, Q, A, Q, P, C, E, P, C, P, Q, E, A, P, B, C, Q].flat();
}
