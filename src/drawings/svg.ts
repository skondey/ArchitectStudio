// Writes a drawing as a stand-alone SVG file, using the paper colours, so it opens the same in any viewer.
import { PAPER, type Drawing, type Layer, type Shape, type Tone } from "./shapes";

const n = (v: number) => Math.round(v * 1000) / 1000;
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const colour = (t: Tone) => (t === "none" ? "none" : PAPER[t]);
const line = (stroke?: Tone, sw = 0.05, dash = false) => (stroke ? ` stroke="${colour(stroke)}" stroke-width="${sw}"${dash ? ` stroke-dasharray="${n(sw * 8)} ${n(sw * 5)}"` : ""}` : "");

function shapeSvg(s: Shape): string {
  switch (s.t) {
    case "rect": return `<rect x="${n(s.x)}" y="${n(s.y)}" width="${n(s.w)}" height="${n(s.h)}" fill="${s.paint ?? colour(s.fill)}"${line(s.stroke, s.sw, s.dash)}/>`;
    case "line": return `<line x1="${n(s.x1)}" y1="${n(s.y1)}" x2="${n(s.x2)}" y2="${n(s.y2)}"${line(s.stroke, s.sw, s.dash)}/>`;
    case "poly": return `<polygon points="${s.pts.map(([x, y]) => `${n(x)},${n(y)}`).join(" ")}" fill="${s.paint ?? colour(s.fill)}"${line(s.stroke, s.sw)}/>`;
    case "path": return `<path d="${s.lines.map((l) => `M${l.map(([x, y]) => `${n(x)} ${n(y)}`).join("L")}${s.closed ? "Z" : ""}`).join("")}" fill="${s.paint ?? "none"}"${s.ink ? ` stroke="${s.ink}" stroke-width="${s.sw}"` : ""}/>`;
    case "arc": {
      const p = (a: number) => `${n(s.cx + s.r * Math.cos((a * Math.PI) / 180))} ${n(s.cy + s.r * Math.sin((a * Math.PI) / 180))}`;
      return `<path d="M${p(s.from)}A${n(s.r)} ${n(s.r)} 0 0 ${s.to > s.from ? 1 : 0} ${p(s.to)}" fill="none"${line(s.stroke, s.sw)}/>`;
    }
    case "text": return `<text x="${n(s.x)}" y="${n(s.y)}" font-size="${n(s.size)}" font-weight="${s.bold ? 600 : 400}"${s.anchor ? ` text-anchor="${s.anchor}"` : ""} fill="${colour(s.tone ?? "ink")}"${s.rotate ? ` transform="rotate(-90 ${n(s.x)} ${n(s.y)})"` : ""}>${esc(s.text)}</text>`;
  }
}

/** The SVG text of a drawing. Pass layers to leave out; exports normally include everything. */
export function drawingToSvg(d: Drawing, hidden: readonly Layer[] = []): string {
  const shapes = d.shapes.filter((s) => !("layer" in s && s.layer && hidden.includes(s.layer)));
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="${n(d.x)} ${n(d.y)} ${n(d.w)} ${n(d.h)}" width="${Math.round(d.w * 40)}" height="${Math.round(d.h * 40)}" font-family="Helvetica, Arial, sans-serif">\n<title>${esc(d.title)}</title>\n<desc>${esc(d.alt)}</desc>\n<rect x="${n(d.x)}" y="${n(d.y)}" width="${n(d.w)}" height="${n(d.h)}" fill="${PAPER.paper}"/>\n${shapes.map(shapeSvg).join("\n")}\n</svg>\n`;
}
