// Writes the drawing set to PDF as real vectors, one A3 sheet per drawing.
// Every sheet carries the project, revision, stage, scale and warnings.
import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from "pdf-lib";
import type { CheckReport } from "@/checks/run";
import { STATUS_TEXT } from "@/checks/run";
import { countryName } from "@/model/regions";
import type { Brief, BuildingModel, Site } from "@/model/schema";
import { OPENING_HEAD, ROOM_HEAD, schedules, sheetList } from "./drawings";
import { FOOTING_HEAD } from "./ground";
import { airRows, escapeRows, frameRows } from "./discipline";
import { circuitRows, fixtureRows } from "./mep";
import { PAPER, type Drawing, type Tone } from "./shapes";

export interface ExportInfo { name: string; revision: string; date: string; stage: string; brief: Brief; site: Site; model: BuildingModel; checks: CheckReport; reviews: { discipline: string; decision: string; scope: string; reviewer: string; date: string }[] }
const PT = 72 / 25.4, W = 420 * PT, H = 297 * PT, M = 10 * PT, BAND = 26 * PT;
const SCALES = [20, 25, 50, 75, 100, 125, 150, 200, 250, 300, 400, 500, 750, 1000, 1500, 2000, 5000];
const hex = (h: string) => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
const color = (t: Exclude<Tone, "none">) => hex(PAPER[t]);
/** The built-in PDF fonts only cover Western letters; others become "?". */
export const printable = (s: string) => s.replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/[–—−]/g, "-").replace(/[^\x20-\x7E\xA0-\xFF]/g, "?");

export async function drawingSet(info: ExportInfo): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(printable(`${info.name}, ${info.revision}`)); pdf.setSubject("Concept design. Not for construction."); pdf.setCreator("ArchitectStudio"); pdf.setProducer("ArchitectStudio");
  const font = await pdf.embedFont(StandardFonts.Helvetica), bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const text = (p: PDFPage, s: string, x: number, y: number, size: number, f: PDFFont = font, tone: Exclude<Tone, "none"> = "ink", max?: number) => {
    let t = printable(s); if (max) while (t.length > 1 && f.widthOfTextAtSize(t, size) > max) t = `${t.slice(0, -4).trimEnd()}...`;
    p.drawText(t, { x, y, size, font: f, color: color(tone) });
  };
  const sheet = (number: string, title: string, scale: string) => {
    const p = pdf.addPage([W, H]);
    p.drawRectangle({ x: M, y: M, width: W - 2 * M, height: H - 2 * M, borderColor: color("ink"), borderWidth: 1 });
    p.drawLine({ start: { x: M, y: M + BAND }, end: { x: W - M, y: M + BAND }, thickness: 1, color: color("ink") });
    const cells: [string, string, number][] = [["Project", info.name, 0.2], ["Sheet", `${number}  ${title}`, 0.23], ["Revision", info.revision, 0.13], ["Date", info.date, 0.09], ["Scale at A3", scale, 0.09], ["Units", "Metres", 0.07], ["Stage", info.stage, 0.07], ["Place", [info.site.locality, info.site.region, countryName(info.site.country)].filter(Boolean).join(", "), 0.12]];
    let x = M; for (const [k, v, w] of cells) { const cw = w * (W - 2 * M); text(p, k, x + 6, M + BAND - 14, 8, font, "muted"); text(p, v, x + 6, M + BAND - 28, 10, bold, "ink", cw - 12); x += cw; p.drawLine({ start: { x, y: M + 20 }, end: { x, y: M + BAND }, thickness: 0.4, color: color("faint") }); }
    text(p, info.reviews.length ? "CONCEPT ONLY. NOT FOR CONSTRUCTION. Reviews cover only the scope listed on sheet A-001." : "CONCEPT ONLY. NOT REVIEWED. NOT FOR CONSTRUCTION. Structure, fire safety, services and local rules have not been checked.", M + 6, M + 7, 9, bold);
    return p;
  };
  // Index and warnings
  const sheets = sheetList(info.model, info.site);
  const rowsPerPage = 40, line = 14, top = H - M - 30;
  const listPages = (number: string, title: string, head: string[], widths: number[], rows: string[][]) => {
    for (let i = 0; i === 0 || i < rows.length; i += rowsPerPage) {
      const p = sheet(rows.length > rowsPerPage ? `${number}.${i / rowsPerPage + 1}` : number, title, "None"), full = W - 2 * M - 40;
      text(p, title, M + 20, top, 16, bold);
      const put = (cells: string[], y: number, f: PDFFont) => { let x = M + 20; cells.forEach((c, k) => { text(p, c, x, y, 9, f, "ink", widths[k] * full - 8); x += widths[k] * full; }); };
      put(head, top - 24, bold); p.drawLine({ start: { x: M + 20, y: top - 28 }, end: { x: W - M - 20, y: top - 28 }, thickness: 0.6, color: color("ink") });
      rows.slice(i, i + rowsPerPage).forEach((r, k) => put(r, top - 42 - k * line, font));
    }
  };
  listPages("A-001", "Drawing index", ["Sheet", "Title", "Status"], [0.12, 0.44, 0.44], [...sheets.map((s) => [s.number, s.title, s.drawing ? "Included" : `Missing. Needed from: ${s.missing}`]), ["A-601", "Room schedule", "Included"], ["A-602", "Door and window schedule", "Included"], ["S-601", "Footing schedule (concept)", "Included"], ["P-601", "Plumbing fixture schedule (concept)", "Included"], ["E-601", "Circuit schedule (concept)", "Included"], ["S-602", "Column schedule (concept)", "Included"], ["F-601", "Escape route distances (concept)", "Included"], ["M-601", "Ventilation schedule (concept)", "Included"], ["A-901", "Checks and assumptions", "Included"], ...info.reviews.map((r) => ["Review", `${r.discipline}: ${r.decision}`, `${r.reviewer}, ${r.date}. Scope: ${r.scope}`])]);

  const draw = (p: PDFPage, d: Drawing, scale: number) => {
    const k = (1000 / scale) * PT, areaW = W - 2 * M, areaH = H - 2 * M - BAND;
    const ox = M + (areaW - d.w * k) / 2 - d.x * k, oy = M + BAND + (areaH + d.h * k) / 2 + d.y * k;
    const X = (x: number) => ox + x * k, Y = (y: number) => oy - y * k;
    for (const s of d.shapes) {
      if (s.t === "rect") p.drawRectangle({ x: X(s.x), y: Y(s.y + s.h), width: s.w * k, height: s.h * k, ...(s.paint ? { color: hex(s.paint) } : s.fill !== "none" ? { color: color(s.fill) } : {}), ...(s.stroke && s.stroke !== "none" ? { borderColor: color(s.stroke), borderWidth: Math.max(0.25, (s.sw ?? 0.05) * k) } : {}), ...(s.dash ? { borderDashArray: [6, 4] } : {}) });
      else if (s.t === "line") p.drawLine({ start: { x: X(s.x1), y: Y(s.y1) }, end: { x: X(s.x2), y: Y(s.y2) }, thickness: Math.max(0.2, s.sw * k), color: color(s.stroke as Exclude<Tone, "none">) });
      else if (s.t === "poly" || s.t === "arc") {
        const pts: [number, number][] = s.t === "poly" ? s.pts : Array.from({ length: 13 }, (_, i) => { const a = ((s.from + ((s.to - s.from) * i) / 12) * Math.PI) / 180; return [s.cx + s.r * Math.cos(a), s.cy + s.r * Math.sin(a)]; });
        const path = pts.map(([x, y], i) => `${i ? "L" : "M"}${(x * k).toFixed(2)} ${(y * k).toFixed(2)}`).join(" ");
        if (s.t === "poly") p.drawSvgPath(`${path} Z`, { x: ox, y: oy, ...(s.paint ? { color: hex(s.paint) } : s.fill !== "none" ? { color: color(s.fill) } : {}), ...(s.stroke && s.stroke !== "none" ? { borderColor: color(s.stroke), borderWidth: Math.max(0.25, (s.sw ?? 0.05) * k) } : {}) });
        else p.drawSvgPath(path, { x: ox, y: oy, borderColor: color(s.stroke as Exclude<Tone, "none">), borderWidth: Math.max(0.2, s.sw * k) });
      } else if (s.t === "path") {
        const path = s.lines.map((l) => `${l.map(([x, y], i) => `${i ? "L" : "M"}${(x * k).toFixed(2)} ${(y * k).toFixed(2)}`).join(" ")}${s.closed ? " Z" : ""}`).join(" ");
        if (path) p.drawSvgPath(path, { x: ox, y: oy, ...(s.paint ? { color: hex(s.paint) } : {}), ...(s.ink ? { borderColor: hex(s.ink), borderWidth: Math.max(0.12, s.sw * k) } : {}) });
      } else if (s.t === "text") {
        const f = s.bold ? bold : font, size = s.size * k, t = printable(s.text), w = f.widthOfTextAtSize(t, size), shift = s.anchor === "middle" ? w / 2 : s.anchor === "end" ? w : 0;
        p.drawText(t, { x: X(s.x) - (s.rotate ? 0 : shift), y: Y(s.y) - (s.rotate ? shift : 0), size, font: f, color: color((s.tone ?? "ink") as Exclude<Tone, "none">), ...(s.rotate ? { rotate: { type: "degrees" as never, angle: 90 } } : {}) });
      }
    }
  };
  for (const s of sheets) {
    if (!s.drawing) continue;
    const scale = scaleFor(s.drawing);
    draw(sheet(s.number, s.title, `1:${scale}`), s.drawing, scale);
  }
  const sch = schedules(info.model, info.site);
  listPages("A-601", "Room schedule", ROOM_HEAD, [0.24, 0.12, 0.1, 0.09, 0.09, 0.09, 0.11, 0.1, 0.06], sch.rooms);
  listPages("A-602", "Door and window schedule", OPENING_HEAD, [0.12, 0.22, 0.12, 0.2, 0.08, 0.08, 0.08, 0.1], sch.openings);
  listPages("S-601", "Footing schedule (concept, for engineer review)", FOOTING_HEAD, [0.07, 0.15, 0.11, 0.08, 0.15, 0.13, 0.13, 0.18], sch.footings);
  listPages("P-601", "Plumbing fixture schedule (concept, for engineer review)", ["Floor", "Room", "Fixture", "x (m)", "y (m)"], [0.2, 0.35, 0.2, 0.12, 0.13], fixtureRows(info.model));
  listPages("E-601", "Circuit schedule (concept, for engineer review)", ["Board", "Circuit", "Kind", "Points"], [0.2, 0.4, 0.25, 0.15], circuitRows(info.model, info.site));
  listPages("S-602", "Column schedule (concept, for engineer review)", ["Column", "x (m)", "y (m)", "Size (mm)", "Service load at base (kN)"], [0.15, 0.15, 0.15, 0.25, 0.3], frameRows(info.model, info.site));
  listPages("F-601", "Escape route distances (concept, for fire engineer review)", ["Floor", "From", "Walk (m)", "To"], [0.2, 0.4, 0.15, 0.25], escapeRows(info.model));
  listPages("M-601", "Ventilation schedule (concept, for mechanical engineer review)", ["Floor", "Room", "Floor area (m²)", "Window area (m²)", "Opening", "Faces", "Cross", "Fan"], [0.12, 0.28, 0.1, 0.1, 0.08, 0.1, 0.07, 0.15], airRows(info.model, info.site));
  listPages("A-901", "Checks and assumptions", ["Item", "Result", "What was found", "Source and limits"], [0.26, 0.1, 0.34, 0.3], [...info.checks.checks.map((c) => [c.title, STATUS_TEXT[c.status], c.found, [c.source, c.limits].filter(Boolean).join(". ")]), ...info.brief.assumptions.map((a) => ["Assumption", a.confirmed ? "Confirmed" : "Not confirmed", a.text, "Brief"]), ...info.brief.unsupported.map((a) => ["Not covered", "", a, "Brief"]), ["Rule set version", "", info.checks.ruleset, ""]]);
  return pdf.save();
}
/** The largest standard scale that fits an A3 sheet. */
export function scaleFor(d: Drawing) {
  const w = (420 - 28), h = (297 - 20 - 26 - 12);
  return SCALES.find((s) => (d.w * 1000) / s <= w && (d.h * 1000) / s <= h) ?? 10000;
}
