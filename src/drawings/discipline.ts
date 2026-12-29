// Structure, fire escape and ventilation layouts for one floor, drawn from the
// concept engines. They show an engineer what the app assumed. They are not
// designs and they never claim that a code is met.
import { unitsFor } from "@/model/regions";
import { lengthText, memberText } from "@/model/units";
import { designFire } from "@/engineering/fire";
import { designFrame } from "@/engineering/structure";
import { designVentilation } from "@/engineering/ventilation";
import { indexModel, round } from "@/model/geometry";
import type { BuildingModel, Site } from "@/model/schema";
import { dimension } from "./dims";
import { ellipse } from "./facade";
import { base, circle, lines, wrap } from "./mep";
import type { Drawing, Shape } from "./shapes";

const unitOf = (levelWidth: number) => Math.min(0.6, Math.max(0.42, levelWidth / 45));
const frame = (title: string, alt: string, level: { width: number; depth: number }, T: number, rows: [string, boolean?][], s: Shape[], bottom = 0): Drawing => {
  const size = T * 0.8, lx = level.width + 2.5;
  lines(s, lx, 0.4, size, rows);
  return { title, alt, x: -T * 2.5, y: -T * 3, w: lx + 58 * size * 0.56 + T * 3 + T * 2.5, h: Math.max(level.depth + T * 5 + bottom, 0.4 + rows.length * size * 1.5 + 1 + T * 3), shapes: s };
};

export function structurePlan(m: BuildingModel, site: Site, levelId: string): Drawing {
  const s: Shape[] = [], { ix, level } = base(m, levelId, s, () => true), whole = designFrame(m, site), T = unitOf(level.width), size = T * 0.7;
  // An upper floor can be smaller than the floor below, so only the frame that stands on this floor is drawn.
  const rooms = ix.byLevel.get(levelId) ?? [], inside = (x: number, y: number) => rooms.some((r) => x >= r.x - 0.05 && x <= r.x + r.w + 0.05 && y >= r.y - 0.05 && y <= r.y + r.d + 0.05);
  const f = { ...whole, columns: whole.columns.filter((c) => inside(c.x, c.y)), beams: whole.beams.filter((b) => inside(b.x1, b.y1) && inside(b.x2, b.y2) && inside((b.x1 + b.x2) / 2, (b.y1 + b.y2) / 2)) };
  for (const b of f.beams) s.push({ t: "line", x1: b.x1, y1: b.y1, x2: b.x2, y2: b.y2, stroke: "footing", sw: b.span > 0 ? 0.28 : 0.2 });
  const labelled = [...f.beams].sort((a, b) => b.span - a.span).slice(0, 6);
  for (const b of labelled) s.push({ t: "text", x: (b.x1 + b.x2) / 2 + (b.y1 === b.y2 ? 0 : 0.3), y: (b.y1 + b.y2) / 2 - (b.y1 === b.y2 ? 0.3 : 0), text: unitsFor(site.country) === "imperial" ? `${Math.round(0.23 / 0.0254)}x${Math.round(b.depth / 0.0254)}` : `230x${Math.round(b.depth * 1000)}`, size: size * 0.8, anchor: b.y1 === b.y2 ? "middle" : "start", tone: "muted" });
  for (const c of f.columns) s.push({ t: "rect", x: c.x - c.size / 2, y: c.y - c.size / 2, w: c.size, h: c.size, fill: "ink" }, { t: "text", x: c.x + c.size / 2 + 0.1, y: c.y - c.size / 2 - 0.1, text: c.id, size: size * 0.8, bold: true, tone: "accent" });
  dimension(s, 0, level.depth + T * 1.2, level.width, level.depth + T * 1.2, `${lengthText(level.width, unitsFor(site.country))}`, T);
  const sizes = [...new Set(f.columns.map((c) => c.size))].sort((a, b) => a - b), rows: [string, boolean?][] = [["STRUCTURAL FRAME, CONCEPT ONLY", true], ["For engineer review. Not for construction.", false], ["", false], ["Frame", true], [`${f.columns.length} columns, ${f.beams.length} beams`, false], ...sizes.map((z): [string, boolean] => [`Column ${memberText(z, unitsFor(site.country))} x ${memberText(z, unitsFor(site.country))} (${f.columns.filter((c) => c.size === z).length})`, false]), [f.beams.length ? `Beam width ${memberText(0.23, unitsFor(site.country))}, depth ${memberText(Math.min(...f.beams.map((b) => b.depth)), unitsFor(site.country))} to ${memberText(Math.max(...f.beams.map((b) => b.depth)), unitsFor(site.country))}` : "No beams on this floor", false], [`Slab ${memberText(f.slab, unitsFor(site.country))} thick`, false], ["", false], ["Assumed", true], ...f.assumptions.flatMap((a): [string, boolean][] => wrap(a, 58).map((l) => [l, false])), ["", false], ["Notes", true], ...f.notes.flatMap((a): [string, boolean][] => wrap(a, 58).map((l) => [l, false]))];
  return frame(`${level.name} structure`, `Concept structural frame for ${level.name}: ${f.columns.length} columns and ${f.beams.length} beams. For engineer review.`, level, T, rows, s);
}

export function firePlan(m: BuildingModel, site: Site, levelId: string): Drawing {
  void site;
  const s: Shape[] = [], ix = indexModel(m), { level } = base(m, levelId, s), fire = designFire(m, ix), here = fire.levels.find((l) => l.levelId === levelId), T = unitOf(level.width), size = T * 0.8;
  if (here) {
    for (const c of here.compartments) s.push({ t: "line", x1: c.x1, y1: c.y1, x2: c.x2, y2: c.y2, stroke: "power", sw: 0.34 });
    for (const r of here.routes) r.pts.slice(1).forEach((b, i) => { const a = r.pts[i]; s.push({ t: "line", x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: "accent", sw: r === here.worst ? 0.09 : 0.03, dash: r !== here.worst }); });
    if (here.worst) s.push({ t: "text", x: here.worst.pts[0][0], y: here.worst.pts[0][1] - 0.35, text: `Longest walk ${lengthText(here.worst.length, unitsFor(site.country), 1)}`, size: size * 0.9, bold: true, tone: "accent" });
    for (const p of here.fireDoors) s.push({ t: "poly", pts: circle(p[0], p[1], 0.2), fill: "paper", stroke: "power", sw: 0.06 }, { t: "text", x: p[0] + 0.26, y: p[1] + 0.12, text: "FD", size: size * 0.55, bold: true, tone: "power" });
    for (const p of here.exits) s.push({ t: "rect", x: p[0] - 0.4, y: p[1] - 0.15, w: 0.8, h: 0.3, fill: "leaf", stroke: "ink", sw: 0.03 }, { t: "text", x: p[0], y: p[1] + 0.8, text: "EXIT", size: size * 0.7, bold: true, anchor: "middle" });
    for (const p of here.callPoints) s.push({ t: "rect", x: p[0] + 0.25, y: p[1] - 0.35, w: 0.22, h: 0.22, fill: "power", stroke: "ink", sw: 0.02 });
    for (const p of here.extinguishers) s.push({ t: "rect", x: p[0] - 0.12, y: p[1] - 0.12, w: 0.24, h: 0.24, fill: "power", stroke: "ink", sw: 0.02 }, { t: "poly", pts: ellipse(p[0], p[1], 0.07, 0.07, 10), fill: "paper" });
  }
  dimension(s, 0, level.depth + T * 1.2, level.width, level.depth + T * 1.2, `${lengthText(level.width, unitsFor(site.country))}`, T);
  const rows: [string, boolean?][] = [["FIRE ESCAPE, CONCEPT ONLY", true], ["For fire engineer review. No code is shown as met.", false], ["", false], ["Key", true], ["Blue line: walk from a room to a stair or exit.", false], ["Red wall: compartment between flats or around stairs.", false], ["FD fire door. Red box: call point. Round red: extinguisher.", false], ["", false], [level.name, true], [here?.worst ? `Longest walk ${lengthText(here.worst.length, unitsFor(site.country), 1)}, from ${here.worst.name}` : "No rooms to measure", false], ...(here?.deadEnd ? [[`Dead-end corridor about ${lengthText(here.deadEnd, unitsFor(site.country), 1)}`, false] as [string, boolean]] : []), [`${here?.extinguishers.length ?? 0} extinguishers`, false], ["", false], ["Flags for the fire engineer", true], ...(fire.flags.length ? fire.flags.flatMap((a): [string, boolean][] => wrap(a, 58).map((l) => [l, false])) : [["None raised by the planning figures.", false] as [string, boolean]]), ["", false], ...fire.notes.flatMap((a): [string, boolean][] => wrap(a, 58).map((l) => [l, false]))];
  return frame(`${level.name} fire escape`, `Concept fire escape layout for ${level.name}${here?.worst ? `. Longest walk ${here.worst.length.toFixed(1)} metres` : ""}. For fire engineer review.`, level, T, rows, s);
}

export function ventilationPlan(m: BuildingModel, site: Site, levelId: string): Drawing {
  const s: Shape[] = [], ix = indexModel(m), { level } = base(m, levelId, s, (r) => r.category === "wet" || r.category === "kitchen"), air = designVentilation(m, ix, site), here = air.rooms.filter((r) => r.levelId === levelId), T = unitOf(level.width), size = T * 0.8;
  for (const a of here) {
    const r = ix.rooms.get(a.roomId)!;
    s.push({ t: "text", x: r.x + r.w / 2, y: r.y + r.d - 0.2, text: `${Math.round(a.share * 100)}% open${a.cross ? ", cross" : ""}`, size: Math.min(size * 0.65, r.w / 9), anchor: "middle", tone: a.low && !a.mechanical ? "power" : "muted" });
    if (a.fan) { if (a.duct) s.push({ t: "line", x1: a.duct[0][0], y1: a.duct[0][1], x2: a.duct[1][0], y2: a.duct[1][1], stroke: "accent", sw: 0.14, dash: true }); s.push({ t: "poly", pts: circle(a.fan[0], a.fan[1], 0.2), fill: "paper", stroke: "ink", sw: 0.04 }, { t: "text", x: a.fan[0] + 0.28, y: a.fan[1] + 0.1, text: a.mechanical ? "Fan" : "Fan", size: size * 0.55 }); }
    if (a.cooling) { s.push({ t: "rect", x: a.cooling.indoor[0] - 0.4, y: a.cooling.indoor[1] - 0.12, w: 0.8, h: 0.24, fill: "pipeCold", stroke: "ink", sw: 0.02 }, { t: "line", x1: a.cooling.indoor[0], y1: a.cooling.indoor[1], x2: a.cooling.outdoor[0], y2: a.cooling.outdoor[1], stroke: "pipeCold", sw: 0.05, dash: true }, { t: "rect", x: a.cooling.outdoor[0] - 0.3, y: a.cooling.outdoor[1] - 0.3, w: 0.6, h: 0.6, fill: "paper", stroke: "pipeCold", sw: 0.06 }, { t: "text", x: a.cooling.outdoor[0], y: a.cooling.outdoor[1] + 0.1, text: "AC", size: size * 0.5, anchor: "middle", bold: true, tone: "pipeCold" }); }
  }
  dimension(s, 0, level.depth + T * 1.2, level.width, level.depth + T * 1.2, `${lengthText(level.width, unitsFor(site.country))}`, T);
  const rows: [string, boolean?][] = [["VENTILATION AND COOLING, CONCEPT ONLY", true], ["For mechanical engineer review. Not for construction.", false], ["", false], ["Key", true], ["Percent: window opening as a share of floor area.", false], ["cross: windows on opposite faces.  Fan: extract fan.", false], ["Blue boxes: cooling units. Dashed: duct or line set.", false], ["", false], [level.name, true], [`${here.filter((r) => r.cross).length} rooms with cross ventilation`, false], [`${here.filter((r) => r.fan).length} extract fans, ${here.filter((r) => r.cooling).length} cooling units`, false], ["", false], ["Flags", true], ...(air.flags.length ? air.flags.flatMap((a): [string, boolean][] => wrap(a, 58).map((l) => [l, false])) : [["None raised by the planning figures.", false] as [string, boolean]]), ["", false], ...air.notes.flatMap((a): [string, boolean][] => wrap(a, 58).map((l) => [l, false]))];
  return frame(`${level.name} ventilation`, `Concept ventilation layout for ${level.name}: ${here.filter((r) => r.fan).length} extract fans. For mechanical engineer review.`, level, T, rows, s, 3);
}

export const frameRows = (m: BuildingModel, site: Site) => designFrame(m, site).columns.map((c) => [c.id, c.x.toFixed(2), c.y.toFixed(2), `${Math.round(c.size * 1000)} x ${Math.round(c.size * 1000)}`, String(c.load)]);
export const escapeRows = (m: BuildingModel) => { const ix = indexModel(m); return designFire(m, ix).levels.flatMap((l) => l.routes.map((r) => [ix.levels.get(l.levelId)!.name, r.name, r.length.toFixed(1), r.stairId ? ix.rooms.get(r.stairId)!.name : "Outside"])); };
export const airRows = (m: BuildingModel, site: Site) => { const ix = indexModel(m); return designVentilation(m, ix, site).rooms.map((r) => [ix.levels.get(r.levelId)!.name, r.name, r.floorArea.toFixed(1), r.windowArea.toFixed(2), `${round(r.share * 100, 0)}%`, r.faces.join(" ") || "none", r.cross ? "Yes" : "No", r.fan ? (r.mechanical ? "Fan needed" : "Fan") : ""]); };
