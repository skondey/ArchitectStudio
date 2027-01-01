// How cut materials look: concrete with aggregate, block and brick with
// joints, broken stone, and each kind of soil. Marks are placed by a repeatable
// rule, so the same drawing always looks the same on screen and in the PDF.
import { finishOf, type Finish } from "@/model/catalog";
import { shade } from "./look";
import type { Shape } from "./shapes";

type Pt = [number, number];
export interface Area { x: number; y: number; w: number; h: number }
const random = (seed: number) => { let s = (Math.abs(Math.round(seed * 977)) % 2147483000) + 11; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; };
const path = (lines: Pt[][], o: { paint?: string; ink?: string; sw?: number; closed?: boolean }): Shape[] => (lines.length ? [{ t: "path", lines, closed: !!o.closed, sw: o.sw ?? 0.012, ...(o.paint ? { paint: o.paint } : {}), ...(o.ink ? { ink: o.ink } : {}) }] : []);
/** A small rough stone around a point. */
const pebble = (rnd: () => number, x: number, y: number, r: number, n = 6): Pt[] => { const t = rnd() * 6; return Array.from({ length: n }, (_, i) => { const a = t + (i / n) * Math.PI * 2, q = r * (0.68 + rnd() * 0.4); return [x + Math.cos(a) * q, y + Math.sin(a) * q * 0.8]; }); };

/** Fills an area with a real-looking material. "scale" makes the grain larger on small-scale drawings. */
export function material(a: Area, id: string, scale = 1, outline = false): Shape[] {
  const f = finishOf(id); if (!f || a.w <= 0.004 || a.h <= 0.004) return [];
  return [{ t: "rect", ...a, fill: "footing", paint: f.color, ...(outline ? { stroke: "ink" as const, sw: 0.025 } : {}) }, ...grain(a, f, scale)];
}
export function grain(a: Area, f: Finish, scale = 1): Shape[] {
  const rnd = random(a.x * 3.1 + a.y * 7.7 + a.w * 13 + a.h * 29 + f.name.length), size = a.w * a.h, line = f.line ?? shade(f.color, 0.75), dark = shade(line, 0.8), light = shade(f.color, 1.3);
  const spots = (per: number, cap: number, r: number, each: (x: number, y: number) => void) => { const n = Math.min(cap, Math.round((size * per) / (scale * scale))); for (let i = 0; i < n; i++) { const mx = Math.min(r, a.w / 2), my = Math.min(r, a.h / 2); each(a.x + mx + rnd() * (a.w - 2 * mx), a.y + my + rnd() * (a.h - 2 * my)); } };
  const dots = (per: number, cap: number, r: number) => { const out: Pt[][] = []; spots(per, cap, r * scale, (x, y) => { const q = r * scale * (0.6 + rnd() * 0.7); out.push([[x - q, y], [x, y - q], [x + q, y], [x, y + q]]); }); return out; };
  const stones = (per: number, cap: number, r: number) => { const out: Pt[][] = []; const most = Math.min(r * scale, a.w / 2.2, a.h / 2.2); spots(per, cap, most * 1.1, (x, y) => out.push(pebble(rnd, x, y, most * (0.45 + rnd() * 0.55)))); return out; };
  const dashes = (per: number, cap: number, len: number) => { const out: Pt[][] = []; spots(per, cap, len * scale * 0.5, (x, y) => { const l = len * scale * (0.3 + rnd() * 0.35); out.push([[Math.max(a.x, x - l), y], [x, y + (rnd() - 0.5) * 0.04 * scale], [Math.min(a.x + a.w, x + l), y]]); }); return out; };
  switch (f.texture) {
    case "concrete": return [...path(stones(26, 420, 0.05), { paint: light, ink: dark, sw: 0.006, closed: true }), ...path(stones(18, 300, 0.035), { paint: line, closed: true, sw: 0 }), ...path(dots(60, 700, 0.008), { paint: dark, closed: true, sw: 0 })];
    case "gravel": return [...path(stones(34, 520, 0.085), { paint: light, ink: dark, sw: 0.01, closed: true }), ...path(stones(26, 420, 0.06), { paint: line, ink: dark, sw: 0.008, closed: true }), ...path(dots(20, 300, 0.012), { paint: dark, closed: true, sw: 0 })];
    case "soil": {
      if (/clay|silt/i.test(f.name)) return [...path(dashes(9, 420, 0.42), { ink: line, sw: 0.016 }), ...path(dashes(4, 200, 0.26), { ink: light, sw: 0.012 }), ...(/silt/i.test(f.name) ? path(dots(16, 420, 0.01), { paint: dark, closed: true, sw: 0 }) : [])];
      if (/topsoil/i.test(f.name)) { const roots: Pt[][] = []; spots(7, 220, 0.06, (x, y) => { const d = Math.min(0.16, a.y + a.h - y); roots.push([[x, y], [x + (rnd() - 0.5) * 0.08, y + d * 0.5], [x + (rnd() - 0.5) * 0.14, y + d]]); }); return [...path(dots(34, 600, 0.016), { paint: dark, closed: true, sw: 0 }), ...path(roots, { ink: light, sw: 0.01 })]; }
      return [...path(dots(46, 900, 0.011), { paint: line, closed: true, sw: 0 }), ...path(dots(18, 400, 0.014), { paint: light, closed: true, sw: 0 }), ...path(stones(1.2, 60, 0.04), { paint: line, closed: true, sw: 0 })];
    }
    case "block": case "brick": {
      const h = (f.texture === "block" ? 0.225 : 0.15) * scale, w = h * 2, out: Pt[][] = []; let row = 0;
      for (let y = a.y; y < a.y + a.h - 0.001; y += h, row++) { if (row) out.push([[a.x, y], [a.x + a.w, y]]); if (a.w > w * 0.6) for (let x = a.x + (row % 2 ? w / 2 : w); x < a.x + a.w - 0.01; x += w) { if (out.length > 1600) break; out.push([[x, y], [x, Math.min(y + h, a.y + a.h)]]); } }
      return path(out, { ink: line, sw: 0.012 * scale });
    }
    case "stone": {
      const out: Pt[][] = [], h = 0.34 * scale; for (let y = a.y; y < a.y + a.h - 0.02; y += h) { if (y > a.y) out.push([[a.x, y], [a.x + a.w * 0.3, y + (rnd() - 0.5) * 0.05], [a.x + a.w * 0.7, y + (rnd() - 0.5) * 0.05], [a.x + a.w, y]]); for (let x = a.x + rnd() * 0.6 * scale; x < a.x + a.w; x += (0.35 + rnd() * 0.5) * scale) { if (out.length > 900) break; out.push([[x, y], [Math.min(a.x + a.w, x + (rnd() - 0.5) * 0.08), Math.min(y + h, a.y + a.h)]]); } }
      return path(out, { ink: line, sw: 0.018 * scale });
    }
    case "boards": case "slats": case "metal": { const s = (f.texture === "metal" ? 0.4 : 0.15) * scale, out: Pt[][] = []; for (let x = a.x + s; x < a.x + a.w - 0.01 && out.length < 500; x += s) out.push([[x, a.y], [x, a.y + a.h]]); return path(out, { ink: line, sw: 0.012 }); }
    case "siding": { const s = 0.2 * scale, out: Pt[][] = []; for (let y = a.y + s; y < a.y + a.h - 0.01 && out.length < 400; y += s) out.push([[a.x, y], [a.x + a.w, y]]); return path(out, { ink: line, sw: 0.012 }); }
    case "tile": { const q = Math.max(0.2, ((f.size ?? 1) / 2)) * scale, out: Pt[][] = []; for (let x = a.x + q; x < a.x + a.w - 0.01 && out.length < 300; x += q) out.push([[x, a.y], [x, a.y + a.h]]); for (let y = a.y + q; y < a.y + a.h - 0.01 && out.length < 600; y += q) out.push([[a.x, y], [a.x + a.w, y]]); return path(out, { ink: line, sw: 0.012 }); }
    case "wood": { const q = 0.16 * scale, out: Pt[][] = []; let row = 0; for (let y = a.y; y < a.y + a.h - 0.01 && out.length < 900; y += q, row++) { if (row) out.push([[a.x, y], [a.x + a.w, y]]); for (let x = a.x + ((row * 0.73) % 1.2) * scale + 0.2; x < a.x + a.w - 0.05; x += 1.2 * scale) out.push([[x, y], [x, Math.min(y + q, a.y + a.h)]]); } return path(out, { ink: line, sw: 0.01 }); }
    case "terrazzo": return path(dots(26, 700, 0.018), { paint: line, closed: true, sw: 0 });
    case "carpet": return path(dots(30, 700, 0.009), { paint: line, closed: true, sw: 0 });
    case "marble": { const out: Pt[][] = []; spots(0.7, 60, 0.3, (x, y) => out.push([[Math.max(a.x, x - 0.5), Math.max(a.y, y - 0.3)], [x, y], [Math.min(a.x + a.w, x + 0.35), Math.min(a.y + a.h, y + 0.4)]])); return path(out, { ink: line, sw: 0.012 }); }
    case "render": return path(dots(2.2, 260, 0.012), { paint: line, closed: true, sw: 0 });
    default: return [];
  }
}
