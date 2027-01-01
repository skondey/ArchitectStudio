// Small pieces that make an elevation look like a real building: window
// frames and panes, doors with panels, roof courses, trees and shrubs. They are
// illustration only. The sizes and places of doors and windows come from the
// model and are never changed here.
import type { Shape } from "./shapes";
import { shade } from "./look";
import type { Plant } from "./planting";

export const ellipse = (cx: number, cy: number, rx: number, ry: number, n = 22): [number, number][] =>
  Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]; });

/** A window: frame, panes with a glint, shadow under the head and a sill. `id` stays on the outer frame. */
export function windowShapes(x: number, y: number, w: number, h: number, id: string, sill: boolean, frame?: string, kind: "casement" | "sliding" | "picture" | "louvre" | "grid" = "casement"): Shape[] {
  const ink = frame ? { paint: frame } : {}, out: Shape[] = [{ t: "rect", x, y, w, h, fill: "frame", ...ink, stroke: "ink", sw: 0.05, id }];
  const f = Math.min(0.07, w / 12, h / 12), panes = kind === "picture" ? 1 : kind === "sliding" ? Math.max(2, Math.round(w / 1.5)) : Math.max(1, Math.round(w / 1.05)), gw = (w - 2 * f) / panes, gy = y + f, gh = h - 2 * f;
  for (let i = 0; i < panes; i++) {
    const gx = x + f + i * gw + (i > 0 ? f / 2 : 0), pw = gw - (i > 0 ? f / 2 : 0) - (i < panes - 1 ? f / 2 : 0);
    out.push({ t: "rect", x: gx, y: gy, w: pw, h: gh, fill: "glass", stroke: "ink", sw: 0.02 });
    out.push({ t: "poly", pts: [[gx, gy], [gx + Math.min(pw * 0.6, gh * 0.6), gy], [gx, gy + Math.min(gh * 0.6, pw * 0.6)]], fill: "sky" });
    out.push({ t: "rect", x: gx, y: gy, w: pw, h: Math.min(0.14, gh * 0.12), fill: "glassDeep" }, { t: "rect", x: gx, y: gy, w: Math.min(0.08, pw * 0.1), h: gh, fill: "glassDeep" });
    if (kind === "grid") { const rows = Math.max(2, Math.round(gh / 0.45)); for (let k = 1; k < rows; k++) out.push({ t: "rect", x: gx, y: gy + (k * gh) / rows - 0.02, w: pw, h: 0.04, fill: "frame", ...ink }); out.push({ t: "rect", x: gx + pw / 2 - 0.02, y: gy, w: 0.04, h: gh, fill: "frame", ...ink }); }
    if (kind === "louvre") { const rows = Math.max(4, Math.round(gh / 0.13)); for (let k = 0; k < rows; k++) out.push({ t: "rect", x: gx, y: gy + (k * gh) / rows, w: pw, h: (gh / rows) * 0.55, fill: "frame", paint: frame ? shade(frame, 1.35) : "#c9c4b8" }); }
  }
  if (sill) out.push({ t: "rect", x: x - 0.1, y: y + h, w: w + 0.2, h: 0.07, fill: "frame", stroke: "ink", sw: 0.03 }, { t: "rect", x: x - 0.05, y: y + h + 0.07, w: w + 0.1, h: 0.05, fill: "shade" });
  return out;
}

/** A timber door with panels and a handle, and a step when it stands at ground level. */
export function doorShapes(x: number, y: number, w: number, h: number, id: string, step: boolean, frame?: string, leaf?: string, kind: "panel" | "glazed" | "plain" | "sliding" = "panel"): Shape[] {
  const paint = leaf ? { paint: leaf } : {}, out: Shape[] = [{ t: "rect", x, y, w, h, fill: "frame", ...(frame ? { paint: frame } : {}), stroke: "ink", sw: 0.05, id }];
  const f = Math.min(0.07, w / 12), leaves = w > 1.3 ? 2 : 1, lw = (w - 2 * f) / leaves;
  for (let i = 0; i < leaves; i++) {
    const lx = x + f + i * lw, ly = y + f, lh = h - f;
    out.push({ t: "rect", x: lx, y: ly, w: lw, h: lh, fill: "timber", ...paint, stroke: "ink", sw: 0.025 });
    const m = Math.min(0.14, lw / 5), top = lh * 0.46, gap = 0.1;
    if (kind === "glazed" || kind === "sliding") out.push({ t: "rect", x: lx + m * 0.7, y: ly + m * 0.7, w: lw - 1.4 * m, h: lh - 1.6 * m, fill: "glass", stroke: "ink", sw: 0.02 }, { t: "poly", pts: [[lx + m * 0.7, ly + m * 0.7], [lx + lw * 0.6, ly + m * 0.7], [lx + m * 0.7, ly + lh * 0.35]], fill: "sky" });
    else if (kind === "panel") out.push({ t: "rect", x: lx + m, y: ly + m, w: lw - 2 * m, h: top - m, fill: "timber", ...paint, stroke: "shade", sw: 0.025 }, { t: "rect", x: lx + m, y: ly + top + gap, w: lw - 2 * m, h: lh - top - gap - m, fill: "timber", ...paint, stroke: "shade", sw: 0.025 });
    const hx = leaves === 2 ? (i === 0 ? lx + lw - m * 0.9 : lx + m * 0.9) : lx + lw - m * 0.9;
    out.push({ t: "line", x1: hx, y1: ly + lh * 0.5, x2: hx, y2: ly + lh * 0.5 + 0.16, stroke: "ink", sw: 0.04 });
  }
  if (step) out.push({ t: "rect", x: x - 0.3, y: y + h - 0.14, w: w + 0.6, h: 0.14, fill: "plinth", stroke: "ink", sw: 0.03 });
  return out;
}

/** Courses of tiles across a roof that is seen from the front: lines between the eaves and the ridge. */
export function roofCourses(pts: [number, number][], rise: number, ink?: string): Shape[] {
  const [a, b, c, d] = pts, n = Math.min(26, Math.max(0, Math.round(rise / 0.3))), out: Shape[] = [];
  if (ink) out.push({ t: "path", ink, sw: 0.025, lines: Array.from({ length: Math.max(0, n - 1) }, (_, i) => { const f = (i + 1) / n; return [[a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f], [d[0] + (c[0] - d[0]) * f, d[1] + (c[1] - d[1]) * f]]; }) });
  else for (let i = 1; i < n; i++) { const f = i / n; out.push({ t: "line", x1: a[0] + (b[0] - a[0]) * f, y1: a[1] + (b[1] - a[1]) * f, x2: d[0] + (c[0] - d[0]) * f, y2: d[1] + (c[1] - d[1]) * f, stroke: "tile", sw: 0.03 }); }
  out.push({ t: "line", x1: b[0], y1: b[1], x2: c[0], y2: c[1], stroke: "ink", sw: 0.08 });
  return out;
}

/** A tree or shrub seen from the side, standing on the ground line at `a`. */
export function plantShapes(p: Plant, a: number): Shape[] {
  if (!p.tree) { const rx = p.r * 0.95, ry = p.r * 0.8; return [{ t: "poly", pts: ellipse(a, -ry * 0.85, rx, ry, 14), fill: "leaf", stroke: "ink", sw: 0.02 }]; }
  const trunk = 1.1 + p.h * 0.3, ry = 0.9 + p.h * 0.38, rx = p.r * 0.85;
  return [{ t: "rect", x: a - 0.1, y: -trunk - 0.2, w: 0.2, h: trunk + 0.2, fill: "trunk" }, { t: "poly", pts: ellipse(a, -trunk - ry * 0.7, rx, ry, 24), fill: "leaf", stroke: "ink", sw: 0.02 }];
}
