// Plumbing and electrical layouts for one floor, drawn from the services
// engine. Symbols are the usual simple ones. These are concept layouts for the
// engineers, not construction drawings.
import { unitsFor } from "@/model/regions";
import { lengthText } from "@/model/units";
import { designElectrical, designPlumbing, type FixtureKind, type PointKind, type Pt } from "@/engineering/services";
import { indexModel, wallLines } from "@/model/geometry";
import type { BuildingModel, Site } from "@/model/schema";
import { dimension, label } from "./dims";
import { ellipse } from "./facade";
import type { Drawing, Shape } from "./shapes";

export function base(m: BuildingModel, levelId: string, s: Shape[], skip: (r: { id: string; category: string; w: number; d: number }) => boolean = () => false) {
  const ix = indexModel(m), level = ix.levels.get(levelId)!;
  for (const r of ix.byLevel.get(levelId)!) { s.push({ t: "rect", x: r.x, y: r.y, w: r.w, h: r.d, fill: r.category === "wet" ? "wet" : "floor", stroke: "faint", sw: 0.02 }); }
  const w = wallLines(m, ix, level);
  for (const x of w.inside) s.push({ t: "line", ...x.seg, stroke: "faint", sw: 0.1 });
  for (const x of w.outside) s.push({ t: "line", ...x.seg, stroke: "muted", sw: 0.22 });
  for (const r of ix.byLevel.get(levelId)!) if (r.role !== "stair" && r.role !== "lift" && r.w * r.d > 3 && !skip(r)) label(s, (r.name.includes(": ") ? r.name.split(": ")[1] : r.name).replace(/^./, (c) => c.toUpperCase()), null, r.x, r.y + r.d * 0.68, r.w, r.d * 0.32);
  return { ix, level };
}
export const circle = (x: number, y: number, r: number) => ellipse(x, y, r, r, 16);
export const lines = (out: Shape[], x: number, y: number, size: number, rows: [string, boolean?][]) => rows.forEach(([text, bold], i) => out.push({ t: "text", x, y: y + i * size * 1.5, text, size, bold: !!bold, tone: bold ? "ink" : "muted" }));
export const wrap = (text: string, n: number) => { const out: string[] = []; for (const w of text.split(" ")) { const last = out.at(-1); if (last !== undefined && last.length + w.length + 1 <= n) out[out.length - 1] = `${last} ${w}`; else out.push(out.length ? `  ${w}` : w); } return out; };

/** Draws a fixture standing against a wall. u runs along the wall and v runs away from it. The anchor is 0.35 m from the wall. */
function fixture(out: Shape[], f: { kind: FixtureKind; x: number; y: number; alongX: boolean; side: 1 | -1 }) {
  const st = { stroke: "pipeCold" as const, sw: 0.04 }, at = (u: number, v: number): Pt => (f.alongX ? [f.x + u, f.y + f.side * v] : [f.x + f.side * v, f.y + u]);
  const box = (u0: number, v0: number, u1: number, v1: number, fill: "paper" | "none" = "paper"): Shape => ({ t: "poly", pts: [at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)], fill, ...st });
  const oval = (u: number, v: number, ru: number, rv: number, fill: "paper" | "none" = "paper"): Shape => ({ t: "poly", pts: Array.from({ length: 20 }, (_, i) => at(u + ru * Math.cos((i / 20) * Math.PI * 2), v + rv * Math.sin((i / 20) * Math.PI * 2))), fill, ...st });
  const dot = (u: number, v: number): Shape => ({ t: "poly", pts: Array.from({ length: 10 }, (_, i) => at(u + 0.04 * Math.cos((i / 10) * Math.PI * 2), v + 0.04 * Math.sin((i / 10) * Math.PI * 2))), fill: "pipeCold" });
  switch (f.kind) {
    case "WC": out.push(box(-0.18, -0.35, 0.18, -0.16), oval(0, 0.02, 0.18, 0.24)); break;
    case "Basin": out.push(box(-0.25, -0.35, 0.25, 0.1), oval(0, -0.1, 0.16, 0.12, "none"), dot(0, -0.1)); break;
    case "Shower": out.push(box(-0.45, -0.35, 0.45, 0.55), { t: "line", x1: at(-0.45, -0.35)[0], y1: at(-0.45, -0.35)[1], x2: at(0.45, 0.55)[0], y2: at(0.45, 0.55)[1], stroke: "pipeCold", sw: 0.03 }, dot(0, 0.1)); break;
    case "Bath": out.push(box(-0.85, -0.35, 0.85, 0.35), oval(0, 0, 0.7, 0.24, "none")); break;
    case "Sink": out.push(box(-0.375, -0.35, 0.375, 0.1), box(-0.32, -0.3, -0.03, 0.05, "none"), box(0.03, -0.3, 0.32, 0.05, "none")); break;
    case "Washer": out.push(box(-0.32, -0.35, 0.32, 0.3), oval(0, 0, 0.18, 0.18, "none")); break;
  }
}
const pipeStyle = { cold: ["pipeCold", 0.06, false], hot: ["pipeHot", 0.06, false], drain: ["drain", 0.1, true], main: ["pipeCold", 0.14, false], sewer: ["drain", 0.16, true] } as const;

export function plumbingPlan(m: BuildingModel, site: Site, levelId: string): Drawing {
  void site;
  const s: Shape[] = [], { ix, level } = base(m, levelId, s, (r) => r.category === "wet" || r.category === "kitchen" || r.category === "service"), p = designPlumbing(m, ix), T = Math.min(0.6, Math.max(0.42, level.width / 45)), size = T * 0.8;
  for (const pipe of p.pipes.filter((q) => q.levelId === levelId)) { const [tone, sw, dash] = pipeStyle[pipe.kind]; pipe.pts.slice(1).forEach((b, i) => { const a = pipe.pts[i]; s.push({ t: "line", x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: tone, sw, ...(dash ? { dash: true } : {}) }); }); }
  for (const f of p.fixtures.filter((q) => q.levelId === levelId)) fixture(s, f);
  for (const st of p.stacks) s.push({ t: "poly", pts: circle(st.x, st.y, 0.17), fill: "drain", stroke: "ink", sw: 0.03 }, { t: "text", x: st.x + 0.25, y: st.y - 0.2, text: st.id, size: size * 0.8, bold: true, tone: "drain" });
  for (const r of p.risers) if (p.stacks.length) s.push({ t: "poly", pts: circle(r.x, r.y, 0.11), fill: "pipeCold", stroke: "ink", sw: 0.02 }, { t: "text", x: r.x + 0.15, y: r.y + 0.35, text: r.id, size: size * 0.7, bold: true, tone: "pipeCold" });
  for (const h of p.heaters.filter((q) => q.levelId === levelId)) s.push({ t: "rect", x: h.x - 0.17, y: h.y - 0.17, w: 0.34, h: 0.34, fill: "pipeHot", stroke: "ink", sw: 0.03 }, { t: "text", x: h.x + 0.22, y: h.y + 0.1, text: "WH", size: size * 0.7, bold: true, tone: "pipeHot" });
  let bottom = level.depth;
  if (level.index === 0 && p.meter && p.manhole) {
    s.push({ t: "rect", x: p.meter[0] - 0.25, y: p.meter[1] - 0.25, w: 0.5, h: 0.5, fill: "pipeCold", stroke: "ink", sw: 0.03 }, { t: "text", x: p.meter[0] + 0.4, y: p.meter[1] + 0.12, text: "Water meter", size: size * 0.8 });
    s.push({ t: "poly", pts: circle(p.manhole[0], p.manhole[1], 0.4), fill: "drain", stroke: "ink", sw: 0.03 }, { t: "text", x: p.manhole[0] - 0.6, y: p.manhole[1] + 0.12, text: "Manhole or septic tank (to be decided)", size: size * 0.8, anchor: "end" });
    bottom = p.manhole[1] + 0.8;
  }
  dimension(s, 0, bottom + T, level.width, bottom + T, `${lengthText(level.width, unitsFor(site.country))}`, T);
  const lx = level.width + 2.5, here = p.fixtures.filter((f) => f.levelId === levelId), count = (k: FixtureKind) => here.filter((f) => f.kind === k).length;
  const rows: [string, boolean?][] = [["PLUMBING LAYOUT, CONCEPT ONLY", true], ["For engineer review. Not for construction.", false], ["", false], ["Key", true], ["Blue: cold water.  Red: hot water.", false], ["Brown dashed: waste and soil pipes.", false], ["SS soil stack.  CW cold riser.  WH water heater.", false], ["", false], [`${level.name}: ${here.length} fixtures`, true], ...(["WC", "Basin", "Shower", "Bath", "Sink", "Washer"] as FixtureKind[]).filter((k) => count(k)).map((k): [string, boolean] => [`${count(k)} ${k}${count(k) > 1 && k !== "Washer" ? "s" : ""}`, false]), ["", false], ["Whole building", true], [`${p.totals.units} typical drainage load units`, false], [`About ${p.totals.cold} m cold, ${p.totals.hot} m hot, ${p.totals.drain} m drain pipe`, false], ["", false], ...p.notes.flatMap((n): [string, boolean][] => wrap(n, 58).map((l) => [l, false]))];
  lines(s, lx, 0.4, size, rows);
  return { title: `${level.name} plumbing`, alt: `Plumbing layout for ${level.name}: ${here.length} fixtures, ${p.stacks.length} soil stacks. Concept for engineer review.`, x: -T * 2, y: -T * 2, w: level.width + 2.5 + 58 * size * 0.56 + T * 3, h: Math.max(bottom + T * 4, 0.4 + rows.length * size * 1.5 + 1), shapes: s };
}

function point(out: Shape[], kind: PointKind, x: number, y: number) {
  const st = { stroke: "ink" as const, sw: 0.03 };
  if (kind === "light") out.push({ t: "poly", pts: circle(x, y, 0.14), fill: "paper", stroke: "light", sw: 0.04 }, { t: "line", x1: x - 0.1, y1: y - 0.1, x2: x + 0.1, y2: y + 0.1, stroke: "light", sw: 0.03 }, { t: "line", x1: x - 0.1, y1: y + 0.1, x2: x + 0.1, y2: y - 0.1, stroke: "light", sw: 0.03 });
  else if (kind === "socket") out.push({ t: "poly", pts: circle(x, y, 0.09), fill: "paper", stroke: "power", sw: 0.04 }, { t: "line", x1: x - 0.12, y1: y, x2: x + 0.12, y2: y, stroke: "power", sw: 0.04 });
  else if (kind === "switch") out.push({ t: "poly", pts: circle(x, y, 0.06), fill: "ink" }, { t: "line", x1: x, y1: y, x2: x + 0.2, y2: y - 0.2, ...st });
  else if (kind === "fan") out.push({ t: "poly", pts: circle(x, y, 0.14), fill: "paper", ...st }, { t: "line", x1: x - 0.1, y1: y, x2: x + 0.1, y2: y, ...st }, { t: "line", x1: x, y1: y - 0.1, x2: x, y2: y + 0.1, ...st });
  else out.push({ t: "rect", x: x - 0.22, y: y - 0.14, w: 0.44, h: 0.28, fill: kind === "cooker" ? "power" : kind === "heater" ? "pipeHot" : "pipeCold", ...st }, { t: "text", x: x + 0.28, y: y + 0.08, text: kind === "ac" ? "AC" : kind === "cooker" ? "Cooker" : "WH", size: 0.28, bold: true });
}

export function electricalPlan(m: BuildingModel, site: Site, levelId: string): Drawing {
  const s: Shape[] = [], { ix, level } = base(m, levelId, s), e = designElectrical(m, ix, site), T = Math.min(0.6, Math.max(0.42, level.width / 45)), size = T * 0.8;
  for (const run of e.runs.filter((q) => q.levelId === levelId)) run.pts.slice(1).forEach((b, i) => { const a = run.pts[i]; s.push({ t: "line", x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: "power", sw: 0.035, ...(run.dedicated ? { dash: true } : {}) }); });
  for (const p of e.points.filter((q) => q.levelId === levelId)) point(s, p.kind, p.x, p.y);
  for (const b of e.boards.filter((q) => q.levelId === levelId)) s.push({ t: "rect", x: b.x - (b.main ? 0.3 : 0.22), y: b.y - (b.main ? 0.2 : 0.14), w: b.main ? 0.6 : 0.44, h: b.main ? 0.4 : 0.28, fill: "power", stroke: "ink", sw: 0.03 }, { t: "text", x: b.x + 0.35, y: b.y - 0.2, text: b.id, size: size * 0.75, bold: true, tone: "power" });
  for (const r of e.risers.filter((q) => q.levelId === levelId)) s.push({ t: "poly", pts: circle(r.x, r.y, 0.17), fill: "paper", stroke: "power", sw: 0.05 }, { t: "text", x: r.x + 0.22, y: r.y + 0.35, text: "Riser", size: size * 0.7, tone: "power" });
  dimension(s, 0, level.depth + T * 1.2, level.width, level.depth + T * 1.2, `${lengthText(level.width, unitsFor(site.country))}`, T);
  const here = e.points.filter((q) => q.levelId === levelId), count = (k: PointKind) => here.filter((p) => p.kind === k).length, circuits = e.circuits.filter((c) => e.boards.some((b) => b.id === c.board && b.levelId === levelId));
  const rows: [string, boolean?][] = [["ELECTRICAL LAYOUT, CONCEPT ONLY", true], ["For engineer review. Not for construction.", false], ["", false], ["Key", true], ["Light point, socket outlet, switch, extractor fan.", false], ["Red boxes: distribution boards and heavy loads.", false], ["Dashed lines: separate supply to one appliance.", false], ["", false], [`${level.name}`, true], [`${count("light")} lights, ${count("socket")} sockets, ${count("switch")} switches`, false], ...(count("ac") ? [[`${count("ac")} cooling points`, false] as [string, boolean]] : []), [`${circuits.length} circuits from ${e.boards.filter((b) => b.levelId === levelId && !b.main).length || 1} board${e.boards.filter((b) => b.levelId === levelId && !b.main).length > 1 ? "s" : ""}`, false], ["", false], ["Whole building", true], [`${e.totals.points.light ?? 0} lights, ${e.totals.points.socket ?? 0} sockets, ${e.totals.circuits} circuits`, false], [`Connected load about ${e.totals.connectedKw} kW (before demand)`, false], ["", false], ...e.notes.flatMap((n): [string, boolean][] => wrap(n, 58).map((l) => [l, false]))];
  lines(s, level.width + 2.5, 0.4, size, rows);
  return { title: `${level.name} electrical`, alt: `Electrical layout for ${level.name}: ${count("light")} lights, ${count("socket")} sockets and ${circuits.length} circuits. Concept for engineer review.`, x: -T * 2, y: -T * 2, w: level.width + 2.5 + 58 * size * 0.56 + T * 3, h: Math.max(level.depth + T * 5, 0.4 + rows.length * size * 1.5 + 1), shapes: s };
}

export const circuitRows = (m: BuildingModel, site: Site) => designElectrical(m, indexModel(m), site).circuits.map((c) => [c.board, c.name, c.kind, String(c.points)]);
export const fixtureRows = (m: BuildingModel) => { const ix = indexModel(m), p = designPlumbing(m, ix); return p.fixtures.map((f) => [ix.levels.get(f.levelId)!.name, ix.rooms.get(f.roomId)!.name, f.kind, String(f.x), String(f.y)]); };
