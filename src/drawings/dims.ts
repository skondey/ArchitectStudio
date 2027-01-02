// Dimension lines shared by every plan: a line with ticks and a length, and chains of them.
import { EPS } from "@/model/geometry";
import { bareLength, type Units } from "@/model/units";
import type { Shape } from "./shapes";

/** Metres between wall lines, drawn as a chain of short dimensions. Lengths too short to print are left unlabelled. */
export function chain(out: Shape[], at: number[], horizontal: boolean, fixed: number, size: number, u: Units = "metric") {
  for (let i = 1; i < at.length; i++) {
    const a = at[i - 1], b = at[i], text = bareLength(b - a, u), fits = (b - a) >= text.length * size * 0.62 + 0.1;
    if (horizontal) dimension(out, a, fixed, b, fixed, fits ? text : "", size); else dimension(out, fixed, a, fixed, b, fits ? text : "", size);
  }
}
export function dimension(out: Shape[], x1: number, y1: number, x2: number, y2: number, text: string, size: number) {
  const vertical = Math.abs(x1 - x2) < EPS, k = size * 0.35;
  out.push({ layer: "dimensions", t: "line", x1, y1, x2, y2, stroke: "muted", sw: 0.025 });
  for (const [x, y] of [[x1, y1], [x2, y2]]) out.push({ layer: "dimensions", t: "line", x1: x - k, y1: y + k, x2: x + k, y2: y - k, stroke: "muted", sw: 0.04 });
  if (text) out.push(vertical ? { layer: "dimensions", t: "text", x: x1 - size * 0.4, y: (y1 + y2) / 2, text, size, anchor: "middle", rotate: true } : { layer: "dimensions", t: "text", x: (x1 + x2) / 2, y: y1 + size * 1.3, text, size, anchor: "middle" });
}

/** Writes a name and a size inside a space. If both do not fit, the name goes in alone. */
export function label(out: Shape[], text: string, sub: string | string[] | null, x: number, y: number, w: number, d: number) {
  const tries = Array.isArray(sub) ? [sub, sub.slice(0, 1), null] : sub ? [[sub], null] : [null];
  for (const t of tries) if (place(out, text, t, x, y, w, d)) return;
}
function place(out: Shape[], text: string, subs: string[] | null, x: number, y: number, w: number, d: number) {
  const sub = subs?.length ? subs : null;
  const words = text.split(" "), cpl = (size: number) => Math.max(3, Math.floor((w - 0.2) / (size * 0.62)));
  let size = 0.42, lines: string[] = [];
  for (; size >= 0.2; size -= 0.04) {
    lines = [];
    for (const word of words) { const last = lines.at(-1); if (last !== undefined && `${last} ${word}`.length <= cpl(size)) lines[lines.length - 1] = `${last} ${word}`; else lines.push(word); }
    if (lines.every((l) => l.length <= cpl(size)) && (sub ?? []).every((s) => s.length <= cpl(size * 0.9)) && (lines.length + (sub?.length ?? 0)) * size * 1.25 <= d - 0.1) break;
  }
  if (size < 0.2) return false;
  const all = sub ? [...lines, ...sub] : lines, lh = size * 1.25, first = lines.length;
  all.forEach((t, i) => out.push({ layer: "labels", t: "text", x: x + w / 2, y: y + d / 2 + (i - (all.length - 1) / 2) * lh + size * 0.35, text: t, size: i >= first ? size * 0.9 : size, anchor: "middle", bold: i < first, tone: i >= first ? "muted" : "ink" }));
  return true;
}
