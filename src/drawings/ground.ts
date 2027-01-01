// Foundation plan, soil profile and footing schedule, worked out from the model
// and the site's ground data. These are concept sketches for an engineer.
import { unitsFor } from "@/model/regions";
import { bareLength, lengthText } from "@/model/units";
import { designFoundation } from "@/engineering/foundation";
import { effectiveSoil, soilWarnings } from "@/engineering/soil";
import { indexModel, round } from "@/model/geometry";
import type { BuildingModel, Site } from "@/model/schema";
import { chain, dimension } from "./dims";
import type { Drawing, Shape } from "./shapes";
import { soilFinish } from "./earth";
import { material } from "./hatch";
import { slabDetail } from "./section";

export const FOOTING_HEAD = ["Mark", "Plan size (m)", "Thickness (m)", "Number", "Largest service load (kN)", "Base below ground (m)", "Allowable bearing (kPa)", "Bearing source"];
const SOURCE_TEXT: Record<string, string> = { assumed: "ASSUMED PLACEHOLDER, not a soil test", unknown: "Not known", user: "Typed in by the user", extracted: "Read from a file, not yet confirmed", tested: "From a ground report, confirmed by the user" };

export function footingSchedule(m: BuildingModel, site: Site): string[][] {
  const f = designFoundation(m, site);
  return f.types.map((t) => [t.mark, `${t.size.toFixed(2)} x ${t.size.toFixed(2)}`, t.thick.toFixed(2), String(t.count), String(t.maxLoad), f.depthToBase.toFixed(2), String(f.bearing), SOURCE_TEXT[f.source] ?? f.source]);
}

/** Text lines stacked down the right of a drawing. */
function legend(out: Shape[], x: number, y: number, size: number, lines: [string, boolean?][]) {
  lines.forEach(([text, bold], i) => out.push({ t: "text", x, y: y + i * size * 1.45, text, size, bold: !!bold, tone: bold ? "ink" : "muted" }));
  return y + lines.length * size * 1.45;
}

export function foundationPlan(m: BuildingModel, site: Site): Drawing {
  const f = designFoundation(m, site), ix = indexModel(m), level = ix.levels.get(f.levelId)!, s: Shape[] = [], u = unitsFor(site.country);
  const T = Math.min(0.6, Math.max(0.42, level.width / 45));
  // Soil around the building, then the ground slab as real concrete.
  const grit = Math.max(1.4, level.width / 14), earth = site.ground === "sand" ? "sandsoil" : site.ground === "clay" ? "claysoil" : site.ground === "rock" ? "rocksoil" : site.ground === "fill" ? "fillsoil" : "subsoil", first = site.soil.layers.find((l) => l.from <= f.depthToBase && l.to > f.depthToBase);
  s.push(...material({ x: -1, y: -1, w: level.width + 2, h: level.depth + 2 }, first ? soilFinish(first.description) : earth, grit));
  s.push(...material({ x: 0, y: 0, w: level.width, h: level.depth }, "rc", grit, true));
  if (m.courtyard) s.push(...material({ x: m.courtyard.x, y: m.courtyard.y, w: m.courtyard.w, h: m.courtyard.d }, "grass", grit, true));
  for (const r of ix.byLevel.get(level.id)!) s.push({ t: "rect", x: r.x, y: r.y, w: r.w, h: r.d, fill: "none", stroke: "faint", sw: 0.03 });
  if (f.raft) s.push({ t: "rect", x: -0.6, y: -0.6, w: level.width + 1.2, h: level.depth + 1.2, fill: "none", stroke: "accent", sw: 0.12, dash: true });
  for (const b of f.beams) s.push({ t: "line", x1: b.x1, y1: b.y1, x2: b.x2, y2: b.y2, stroke: "footing", sw: 0.4 });
  for (const w of f.walls) s.push({ t: "line", x1: w.x1, y1: w.y1, x2: w.x2, y2: w.y2, stroke: "ink", sw: 0.1 });
  for (const c of f.columns) {
    s.push({ t: "rect", x: c.x - c.size / 2, y: c.y - c.size / 2, w: c.size, h: c.size, fill: "footing", paint: "#94928b", stroke: "ink", sw: 0.05, dash: true });
    s.push({ t: "rect", x: c.x - 0.15, y: c.y - 0.15, w: 0.3, h: 0.3, fill: "ink" });
    s.push({ t: "text", x: c.x + 0.2, y: c.y - 0.25, text: c.mark, size: T * 0.8, bold: true, tone: "accent" });
  }
  const xs = [...new Set([0, level.width, ...f.columns.map((c) => c.x)].map((v) => round(v, 2)))].sort((a, b) => a - b), ys = [...new Set([0, level.depth, ...f.columns.map((c) => c.y)].map((v) => round(v, 2)))].sort((a, b) => a - b);
  // Column grid lines of the outer rows only keep the chains readable.
  const bottom = level.depth + T * 1.6, left = -T * 1.8;
  chain(s, xs.filter((v) => f.columns.some((c) => Math.abs(c.y - level.depth) < 0.5 && Math.abs(c.x - v) < 0.05) || v === 0 || v === level.width), true, bottom, T * 0.75, u);
  chain(s, ys.filter((v) => f.columns.some((c) => c.x < 0.5 && Math.abs(c.y - v) < 0.05) || v === 0 || v === level.depth), false, left, T * 0.75, u);
  dimension(s, 0, bottom + T * 2.4, level.width, bottom + T * 2.4, `${lengthText(level.width, unitsFor(site.country))}`, T);
  dimension(s, left - T * 2.4, 0, left - T * 2.4, level.depth, `${lengthText(level.depth, unitsFor(site.country))}`, T);
  const lx = level.width + 3.5, size = T * 0.78;
  let y = legend(s, lx, 0.4, size, [["FOUNDATION LAYOUT, CONCEPT ONLY", true], ["For engineer review. Not for construction.", false]]) + size;
  y = legend(s, lx, y, size, [["Footings", true], ...f.types.map((t): [string, boolean] => [`${t.mark}  ${bareLength(t.size, u)} x ${bareLength(t.size, u)} x ${lengthText(t.thick, u)}   (${t.count})`, false])]) + size;
  y = legend(s, lx, y, size, [["Ground", true], [`Allowable bearing ${f.bearing} kPa`, false], [SOURCE_TEXT[f.source] ?? f.source, f.placeholder], [`Base ${lengthText(f.depthToBase, u)} below ground${f.depthAssumed ? " (assumed)" : ""}`, false], [`Service load about ${f.totalLoad.toLocaleString("en-GB")} kN`, false], [`${f.columns.length} columns, ${f.beamLength} m of ground beam`, false]]) + size;
  y = legend(s, lx, y, size, [["Notes", true], ...f.notes.slice(0, 5).flatMap((n): [string, boolean][] => wrap(n, 62).map((l) => [l, false]))]);
  const under = Math.max(level.depth + T * 9, y + 1), detail = slabDetail(m, site, left, under, T, u); s.push(...detail.shapes);
  const nx = level.width + T * 2.4 + 0.6;
  s.push({ t: "poly", pts: [[nx, 0], [nx + T * 0.7, T * 2.2], [nx, T * 1.7], [nx - T * 0.7, T * 2.2]], fill: "ink" }, { t: "text", x: nx, y: T * 3.5, text: "N", size: T, anchor: "middle", bold: true });
  return { title: "Foundation plan", alt: `Foundation layout for ${level.name}: ${f.columns.length} columns with pad footings sized for ${f.bearing} kilopascals${f.placeholder ? ", a placeholder because no ground data was given" : ""}. For engineer review.`, x: left - T * 6, y: -T * 2, w: Math.max(lx + 62 * size * 0.56 + 2 - (left - T * 6), detail.w + T * 6), h: under + detail.h + T * 3, shapes: s };
}

/** Breaks text into lines of at most n letters. */
function wrap(text: string, n: number) { const out: string[] = []; for (const w of text.split(" ")) { const last = out.at(-1); if (last !== undefined && last.length + w.length + 1 <= n) out[out.length - 1] = `${last} ${w}`; else out.push(out.length ? `  ${w}` : w); } return out; }


/** A drawn borehole log with the footing level, groundwater and the numbers the sizes were based on. */
export function soilProfile(m: BuildingModel, site: Site): Drawing {
  const f = designFoundation(m, site), soil = site.soil, eff = effectiveSoil(site), s: Shape[] = [], layers = [...soil.layers].sort((a, b) => a.from - b.from);
  const depth = Math.max(6, Math.ceil(Math.max(0, ...layers.map((l) => l.to), eff.depth + 2, soil.groundwaterDepth ?? 0)));
  const W = 6, size = 0.34, base = eff.depth, water = soil.groundwaterDepth, right = W + 9, bigFooting = f.types.at(-1);
  s.push({ t: "text", x: 0, y: -1.2, text: "SOIL PROFILE, CONCEPT ONLY", size: 0.5, bold: true });
  s.push({ t: "text", x: 0, y: -0.65, text: "Depths in metres below ground level. For engineer review.", size, tone: "muted" });
  // Text inside a layer keeps clear of the footing and water lines that cross it.
  const clear = (y: number) => { let at = y; for (let i = 0; i < 4; i++) for (const line of [base, water]) if (line !== null && Math.abs(at - size * 0.3 - line) < size * 0.75) at = line + size * 1.2; return at; };
  if (layers.length) for (const l of layers) {
    s.push(...material({ x: 0, y: l.from, w: W, h: l.to - l.from }, soilFinish(l.description), 1, true), { t: "rect", x: 0.1, y: Math.max(l.from + 0.02, l.from + (l.to - l.from) / 2 - size * 1.5), w: Math.min(W - 0.2, 0.3 + Math.max(l.description.length, 24) * size * 0.56), h: Math.min(size * 2.8, l.to - l.from - 0.04), fill: "paper" });
    const high = l.to - l.from, note = `${l.from.toFixed(1)} to ${l.to.toFixed(1)} m${l.spt !== null ? `, SPT N = ${l.spt}` : ""}`;
    if (high >= size * 2.6) s.push({ t: "text", x: 0.2, y: clear(l.from + high / 2 - size * 0.2), text: l.description.length > 40 ? `${l.description.slice(0, 39)}…` : l.description, size, bold: true }, { t: "text", x: 0.2, y: clear(l.from + high / 2 - size * 0.2) + size * 1.3, text: note, size: size * 0.85, tone: "muted" });
    else if (high >= size * 1.3) s.push({ t: "text", x: 0.2, y: l.from + high / 2 + size * 0.3, text: `${l.description.length > 24 ? `${l.description.slice(0, 23)}…` : l.description}  ${note}`, size: size * 0.8 });
  } else {
    s.push(...material({ x: 0, y: 0, w: W, h: depth }, "subsoil", 1, true), { t: "rect", x: 0.1, y: 1.2 - size * 1.2, w: W - 0.2, h: size * 4.6, fill: "paper" });
    s.push({ t: "text", x: 0.2, y: 1.2, text: "No borehole or test pit log.", size, bold: true }, { t: "text", x: 0.2, y: 1.2 + size * 1.4, text: "Upload a soil report on the Site page,", size }, { t: "text", x: 0.2, y: 1.2 + size * 2.8, text: "or type in the layers.", size });
  }
  for (let d = 1; d <= depth; d++) s.push({ t: "line", x1: -0.3, y1: d, x2: 0, y2: d, stroke: "muted", sw: 0.03 }, { t: "text", x: -0.45, y: d + size * 0.35, text: String(d), size, anchor: "end" });
  s.push({ t: "line", x1: -0.3, y1: 0, x2: right - 0.2, y2: 0, stroke: "ink", sw: 0.1 }, { t: "text", x: right, y: size * 0.35, text: "Ground level", size, bold: true });
  s.push({ t: "line", x1: 0, y1: base, x2: right - 0.2, y2: base, stroke: "accent", sw: 0.06, dash: true }, { t: "text", x: right, y: base + size * 0.35, text: `Base of footing ${base.toFixed(2)} m${eff.depthAssumed ? " (assumed)" : ""}`, size, tone: "accent" });
  if (water !== null) s.push({ t: "line", x1: 0, y1: water, x2: right - 0.2, y2: water, stroke: "pipeCold", sw: 0.06, dash: true }, { t: "text", x: right, y: water + size * 0.35, text: `Groundwater ${water.toFixed(2)} m`, size, tone: "pipeCold" });
  if (bigFooting) { const cx = W + 4.2, t = bigFooting.thick, w = Math.min(bigFooting.size, 3.4); s.push({ t: "rect", x: cx - w / 2, y: base - t, w, h: t, fill: "footing", paint: "#aeaca5", stroke: "ink", sw: 0.06 }, { t: "rect", x: cx - 0.15, y: 0.2, w: 0.3, h: base - t - 0.2, fill: "ink" }, { t: "text", x: cx, y: base + 0.6, text: `Largest footing ${bigFooting.mark}: ${bigFooting.size.toFixed(2)} m square`, size: size * 0.85, anchor: "middle" }); }
  const lines: [string, boolean?][] = [["Basis of the footing sizes", true], [`Allowable bearing ${f.bearing} kPa`, false], [SOURCE_TEXT[f.source] ?? f.source, f.placeholder], ...soilWarnings(soil).slice(0, 4).flatMap((w): [string, boolean][] => wrap(w, 70).map((l) => [l, false]))];
  legend(s, 0, depth + 1.2, size, lines);
  return { title: "Soil profile", alt: layers.length ? `Soil profile with ${layers.length} layers down to ${layers.at(-1)!.to} metres. Footing base at ${base} metres.` : "Soil profile with no ground log. Upload a soil report or type in the layers.", x: -2, y: -2, w: right + 8, h: depth + 5 + lines.length * size * 1.45, shapes: s };
}