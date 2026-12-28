// Derives every 2D drawing and schedule from the building model. Nothing here
// stores geometry of its own, so the views cannot disagree with each other.
import { area, courtWall, EPS, FACES, indexModel, isHorizontal, openingSegment, outsideWall, segmentLength, sharedWall, type Face, type ModelIndex, type Segment } from "@/model/geometry";
import type { BuildingModel, Level, Site } from "@/model/schema";
import type { Drawing, Shape, Tone } from "./shapes";

const m2 = (n: number) => `${n.toFixed(1)} m²`;
const len = (n: number) => `${n.toFixed(2)} m`;
export const FACE_NAMES: Record<Face, string> = { N: "North", S: "South", E: "East", W: "West" };

/** Interior walls (once each) and outside walls of one floor. */
export function wallLines(m: BuildingModel, ix: ModelIndex, level: Level) {
  const rooms = ix.byLevel.get(level.id)!;
  const inside: { a: string; b: string; seg: Segment }[] = [], outside: { a: string; seg: Segment }[] = [];
  rooms.forEach((a, i) => {
    for (const b of rooms.slice(i + 1)) { const seg = sharedWall(a, b); if (seg) inside.push({ a: a.id, b: b.id, seg }); }
    for (const f of FACES) { const seg = outsideWall(a, level, f); if (seg) outside.push({ a: a.id, seg }); }
    const seg = courtWall(a, m.courtyard); if (seg) outside.push({ a: a.id, seg });
  });
  return { inside, outside };
}

function label(out: Shape[], text: string, sub: string | null, x: number, y: number, w: number, d: number) {
  const words = text.split(" "), cpl = (size: number) => Math.max(3, Math.floor((w - 0.2) / (size * 0.56)));
  let size = 0.42, lines: string[] = [];
  for (; size >= 0.2; size -= 0.04) {
    lines = [];
    for (const word of words) { const last = lines.at(-1); if (last !== undefined && `${last} ${word}`.length <= cpl(size)) lines[lines.length - 1] = `${last} ${word}`; else lines.push(word); }
    if (lines.every((l) => l.length <= cpl(size)) && (lines.length + (sub ? 1 : 0)) * size * 1.25 <= d - 0.1) break;
  }
  if (size < 0.2) return;
  const all = sub ? [...lines, sub] : lines, lh = size * 1.25;
  all.forEach((t, i) => out.push({ t: "text", x: x + w / 2, y: y + d / 2 + (i - (all.length - 1) / 2) * lh + size * 0.35, text: t, size: sub && i === all.length - 1 ? size * 0.9 : size, anchor: "middle", bold: !(sub && i === all.length - 1), tone: sub && i === all.length - 1 ? "muted" : "ink" }));
}
function dimension(out: Shape[], x1: number, y1: number, x2: number, y2: number, text: string, size: number) {
  const vertical = Math.abs(x1 - x2) < EPS, k = size * 0.35;
  out.push({ t: "line", x1, y1, x2, y2, stroke: "muted", sw: 0.025 });
  for (const [x, y] of [[x1, y1], [x2, y2]]) out.push({ t: "line", x1: x - k, y1: y + k, x2: x + k, y2: y - k, stroke: "muted", sw: 0.04 });
  out.push(vertical ? { t: "text", x: x1 - size * 0.4, y: (y1 + y2) / 2, text, size, anchor: "middle", rotate: true } : { t: "text", x: (x1 + x2) / 2, y: y1 + size * 1.3, text, size, anchor: "middle" });
}

export function floorPlan(m: BuildingModel, levelId: string, highlight?: string): Drawing {
  const ix = indexModel(m), level = ix.levels.get(levelId)!, rooms = ix.byLevel.get(levelId)!, s: Shape[] = [];
  const T = Math.min(0.6, Math.max(0.42, level.width / 45));
  if (level.index === 0) for (const o of m.outside) { s.push({ t: "rect", x: o.x, y: o.y, w: o.w, h: o.d, fill: o.kind === "terrace" ? "terrace" : "parking", stroke: "faint", sw: 0.04, dash: true }); label(s, o.name, null, o.x, o.y, o.w, o.d); }
  if (m.courtyard) { const c = m.courtyard; s.push({ t: "rect", x: c.x, y: c.y, w: c.w, h: c.d, fill: level.index <= 0 ? "green" : "paper" }); label(s, level.index <= 0 ? "Courtyard" : "Open to courtyard", m2(area(c)), c.x, c.y, c.w, c.d); }
  for (const r of rooms) {
    const fill: Tone = r.category === "wet" ? "wet" : r.role === "corridor" || r.role === "entrance" || (r.unit && r.category === "circulation") ? "shared" : "floor";
    s.push({ t: "rect", x: r.x, y: r.y, w: r.w, h: r.d, fill, id: r.id });
    if (r.role === "stair") {
      const alongX = r.w > r.d, n = 12, run = (alongX ? r.w : r.d) - 0.9;
      for (let i = 0; i <= n; i++) { const p = 0.45 + (i * run) / n; s.push(alongX ? { t: "line", x1: r.x + p, y1: r.y + 0.15, x2: r.x + p, y2: r.y + r.d - 0.15, stroke: "faint", sw: 0.03 } : { t: "line", x1: r.x + 0.15, y1: r.y + p, x2: r.x + r.w - 0.15, y2: r.y + p, stroke: "faint", sw: 0.03 }); }
    }
    if (r.role === "lift") s.push({ t: "line", x1: r.x, y1: r.y, x2: r.x + r.w, y2: r.y + r.d, stroke: "faint", sw: 0.03 }, { t: "line", x1: r.x + r.w, y1: r.y, x2: r.x, y2: r.y + r.d, stroke: "faint", sw: 0.03 });
  }
  if (highlight && ix.rooms.get(highlight)?.levelId === levelId) { const r = ix.rooms.get(highlight)!; s.push({ t: "rect", x: r.x, y: r.y, w: r.w, h: r.d, fill: "none", stroke: "accent", sw: 0.3 }); }
  const walls = wallLines(m, ix, level);
  for (const w of walls.inside) s.push({ t: "line", ...w.seg, stroke: "ink", sw: 0.12 });
  for (const w of walls.outside) s.push({ t: "line", ...w.seg, stroke: "ink", sw: 0.3 });
  for (const o of m.openings) {
    if (o.levelId !== levelId) continue;
    const g = openingSegment(m, ix, o); if (!g) continue;
    const out = o.other.startsWith("out:") || o.other === "court", t = out ? 0.32 : 0.16;
    if (o.kind === "window") { s.push({ t: "line", ...g, stroke: "paper", sw: 0.2 }, { t: "line", ...g, stroke: "ink", sw: 0.04, id: o.id }); continue; }
    s.push({ t: "line", ...g, stroke: "shared", sw: t });
    if (o.kind === "passage") continue;
    const room = ix.rooms.get(o.roomId)!, w = segmentLength(g), leaves = w > 1.3 ? 2 : 1, leaf = w / leaves;
    // Doors are drawn opening into the room.
    if (isHorizontal(g)) {
      const dir = room.y + room.d / 2 > g.y1 ? 1 : -1;
      s.push({ t: "line", x1: g.x1, y1: g.y1, x2: g.x1, y2: g.y1 + dir * leaf, stroke: "ink", sw: 0.05 }, { t: "arc", cx: g.x1, cy: g.y1, r: leaf, from: 0, to: dir * 90, stroke: "ink", sw: 0.03 });
      if (leaves === 2) s.push({ t: "line", x1: g.x2, y1: g.y1, x2: g.x2, y2: g.y1 + dir * leaf, stroke: "ink", sw: 0.05 }, { t: "arc", cx: g.x2, cy: g.y1, r: leaf, from: 180, to: 180 - dir * 90, stroke: "ink", sw: 0.03 });
    } else {
      const dir = room.x + room.w / 2 > g.x1 ? 1 : -1;
      s.push({ t: "line", x1: g.x1, y1: g.y1, x2: g.x1 + dir * leaf, y2: g.y1, stroke: "ink", sw: 0.05 }, { t: "arc", cx: g.x1, cy: g.y1, r: leaf, from: 90, to: dir > 0 ? 0 : 180, stroke: "ink", sw: 0.03 });
      if (leaves === 2) s.push({ t: "line", x1: g.x1, y1: g.y2, x2: g.x1 + dir * leaf, y2: g.y2, stroke: "ink", sw: 0.05 }, { t: "arc", cx: g.x1, cy: g.y2, r: leaf, from: -90, to: dir > 0 ? 0 : -180, stroke: "ink", sw: 0.03 });
    }
  }
  for (const r of rooms) if (r.role !== "stair" && r.role !== "lift") label(s, r.name.includes(": ") ? r.name.split(": ")[1] : r.name, r.w * r.d > 5 ? m2(area(r)) : null, r.x, r.y, r.w, r.d);
  const ext = level.index === 0 ? m.outside : [];
  const x0 = Math.min(0, ...ext.map((o) => o.x)), y0 = Math.min(0, ...ext.map((o) => o.y)), x1 = Math.max(level.width, ...ext.map((o) => o.x + o.w)), y1 = Math.max(level.depth, ...ext.map((o) => o.y + o.d));
  dimension(s, 0, y1 + T * 1.6, level.width, y1 + T * 1.6, len(level.width), T);
  dimension(s, x0 - T * 1.4, 0, x0 - T * 1.4, level.depth, len(level.depth), T);
  const nx = x1 + T * 2.6;
  s.push({ t: "poly", pts: [[nx, y0], [nx + T * 0.7, y0 + T * 2.2], [nx, y0 + T * 1.7], [nx - T * 0.7, y0 + T * 2.2]], fill: "ink" }, { t: "text", x: nx, y: y0 + T * 3.5, text: "N", size: T, anchor: "middle", bold: true });
  const pad = T * 3.4;
  return { title: `${level.name} plan`, alt: `${level.name} plan with ${rooms.length} spaces, ${len(level.width)} by ${len(level.depth)}. A room list with sizes is beside the drawing.`, x: x0 - pad, y: y0 - T, w: x1 - x0 + pad + T * 4.4, h: y1 - y0 + T * 5, shapes: s };
}

export const roofRise = (m: BuildingModel) => { const top = m.levels.reduce((a, b) => (b.index > a.index ? b : a)); return m.roof === "flat" ? 0.4 : Math.min(top.depth * 0.22, 6); };
const above = (m: BuildingModel) => m.levels.filter((l) => l.index >= 0).sort((a, b) => a.index - b.index);

export function elevation(m: BuildingModel, face: Face): Drawing {
  const ix = indexModel(m), s: Shape[] = [], ls = above(m), ns = face === "N" || face === "S", ground = ls[0], top = ls.at(-1)!;
  const span = ns ? ground.width : ground.depth, mirror = face === "N" || face === "E", rise = roofRise(m), H = top.elevation + top.height;
  const X = (a: number, w = 0) => (mirror ? span - a - w : a);
  // Upper floors stand further back on the east side, so they are drawn first.
  const size = Math.min(0.9, Math.max(0.4, span / 40));
  const rw = ns ? top.width : top.depth;
  if (m.roof !== "flat") {
    const inset = m.roof === "hip" ? Math.min(top.depth / 2, rw / 2) : ns ? 0 : rw / 2, x = X(0, rw), o = 0.4;
    s.push({ t: "poly", pts: [[x - o, -H], [x + (ns && m.roof === "gable" ? -o : inset), -H - rise], [x + rw - (ns && m.roof === "gable" ? -o : inset), -H - rise], [x + rw + o, -H]], fill: "roof", stroke: "ink", sw: 0.05 });
  }
  for (const l of [...ls].reverse()) {
    const w = ns ? l.width : l.depth, isTop = l === top;
    s.push({ t: "rect", x: X(0, w), y: -(l.elevation + l.height + (isTop && m.roof === "flat" ? rise : 0)), w, h: l.height + (isTop && m.roof === "flat" ? rise : 0), fill: l.index % 2 ? "wallAlt" : "wall", stroke: "ink", sw: 0.05 });
  }
  for (const o of m.openings) {
    if (o.other !== `out:${face}`) continue;
    const g = openingSegment(m, ix, o), l = ix.levels.get(o.levelId)!; if (!g || l.index < 0) continue;
    const a = ns ? g.x1 : g.y1, w = segmentLength(g), y = -(l.elevation + o.sill + o.height);
    s.push({ t: "rect", x: X(a, w), y, w, h: o.height, fill: o.kind === "door" ? "muted" : "glass", stroke: "ink", sw: 0.05, id: o.id });
    if (w > 1.3) s.push({ t: "line", x1: X(a, w) + w / 2, y1: y, x2: X(a, w) + w / 2, y2: y + o.height, stroke: "ink", sw: 0.04 });
  }
  s.push({ t: "line", x1: -1.5, y1: 0, x2: span + 1.5, y2: 0, stroke: "ink", sw: 0.1 });
  let lastY = Infinity;
  for (const z of [...ls.map((l) => l.elevation), H]) { if (lastY - -z < size * 1.2) continue; lastY = -z; s.push({ t: "line", x1: span + 0.8, y1: -z, x2: span + 1.6, y2: -z, stroke: "muted", sw: 0.03 }, { t: "text", x: span + 1.8, y: -z + size * 0.35, text: z ? `+${z.toFixed(2)}` : "0.00", size }); }
  return { title: `${FACE_NAMES[face]} elevation`, alt: `${FACE_NAMES[face]} elevation. ${ls.length} floors above ground, ${len(H)} to the top of the walls.`, x: -2, y: -H - rise - 1, w: span + 3.8 + size * 4.2, h: H + rise + 2.2, shapes: s };
}

/** A cut from north to south through the first stair, or the middle of the plan. */
export function section(m: BuildingModel): Drawing {
  const s: Shape[] = [], levels = [...m.levels].sort((a, b) => a.index - b.index), stair = m.rooms.find((r) => r.role === "stair");
  const cut = stair ? stair.x + stair.w / 2 : Math.min(...levels.map((l) => l.width)) / 2, depth = levels[0].depth, top = levels.at(-1)!, H = top.elevation + top.height, low = levels[0].elevation, rise = roofRise(m);
  const size = Math.min(0.8, Math.max(0.36, depth / 28));
  s.push({ t: "rect", x: -3, y: 0, w: depth + 6, h: Math.max(1.6, -low + 1), fill: "ground" });
  for (const l of levels) {
    s.push({ t: "rect", x: 0, y: -(l.elevation + l.height), w: depth, h: l.height, fill: "floor" });
    for (const r of m.rooms.filter((r) => r.levelId === l.id && r.x < cut && r.x + r.w > cut)) {
      for (const y of [r.y, r.y + r.d]) s.push({ t: "line", x1: y, y1: -l.elevation, x2: y, y2: -(l.elevation + l.height), stroke: "ink", sw: y < EPS || Math.abs(y - depth) < EPS ? 0.3 : 0.12 });
      label(s, r.name, null, r.y, -(l.elevation + l.height), r.d, l.height);
    }
    if (m.courtyard && cut > m.courtyard.x && cut < m.courtyard.x + m.courtyard.w) s.push({ t: "rect", x: m.courtyard.y, y: -(l.elevation + l.height), w: m.courtyard.d, h: l.height, fill: "paper" });
    s.push({ t: "rect", x: 0, y: -l.elevation, w: depth, h: 0.25, fill: "ink" });
  }
  s.push({ t: "rect", x: 0, y: -H - 0.25, w: depth, h: 0.25, fill: "ink" });
  if (m.roof !== "flat") s.push({ t: "poly", pts: [[-0.4, -H - 0.25], [depth / 2, -H - rise], [depth + 0.4, -H - 0.25]], fill: "roof", stroke: "ink", sw: 0.06 });
  s.push({ t: "line", x1: -3, y1: 0, x2: 0, y2: 0, stroke: "ink", sw: 0.1 }, { t: "line", x1: depth, y1: 0, x2: depth + 3, y2: 0, stroke: "ink", sw: 0.1 });
  for (const l of levels) s.push({ t: "text", x: depth + 0.8, y: -l.elevation - 0.15, text: `${l.elevation >= 0 ? "+" : ""}${l.elevation.toFixed(2)} ${l.name}`, size });
  return { title: "Section A-A", alt: `Section from north to south, ${len(cut)} from the west side. Floor thicknesses are symbols, not designed sizes.`, x: -3.2, y: -H - rise - 0.8, w: depth + 6.4 + size * 8, h: H + rise + Math.max(1.6, -low + 1) + 1, shapes: s };
}

export function roofPlan(m: BuildingModel): Drawing {
  const s: Shape[] = [], ls = above(m), g = ls[0], top = ls.at(-1)!, T = Math.max(0.42, g.width / 45);
  for (const l of ls) s.push({ t: "rect", x: 0, y: 0, w: l.width, h: l.depth, fill: l === top ? "roof" : "shared", stroke: "ink", sw: 0.08 });
  if (m.courtyard) s.push({ t: "rect", x: m.courtyard.x, y: m.courtyard.y, w: m.courtyard.w, h: m.courtyard.d, fill: "green", stroke: "ink", sw: 0.08 });
  const D = top.depth, W = top.width;
  if (m.roof !== "flat" && !m.courtyard) {
    const i = m.roof === "hip" ? Math.min(D, W) / 2 : 0;
    s.push({ t: "line", x1: i, y1: D / 2, x2: W - i, y2: D / 2, stroke: "ink", sw: 0.06 });
    if (i) for (const [a, b, c] of [[0, 0, i], [0, D, i], [W, 0, W - i], [W, D, W - i]]) s.push({ t: "line", x1: a, y1: b, x2: c, y2: D / 2, stroke: "ink", sw: 0.06 });
  }
  s.push({ t: "text", x: W / 2, y: D / 4 + T / 2, text: m.roof === "flat" ? "Flat roof. Falls and outlets to be designed." : `${m.roof === "gable" ? "Gable" : "Hipped"} roof. Pitch and drainage to be designed.`, size: Math.min(T, W / 26), anchor: "middle" });
  dimension(s, 0, g.depth + T * 1.6, g.width, g.depth + T * 1.6, len(g.width), T);
  return { title: "Roof plan", alt: `Roof plan, ${m.roof} roof.`, x: -T, y: -T, w: g.width + 2 * T, h: g.depth + T * 5, shapes: s };
}

/** House placed centrally on the plot. Boundaries come only from sizes the user gave. */
export function sitePlan(m: BuildingModel, site: Site): Drawing | null {
  const { plotWidth: pw, plotDepth: pd } = site; if (!pw || !pd) return null;
  const s: Shape[] = [], ls = above(m), b = buildingExtent(m), ox = (pw - b.w) / 2 - b.x, oy = Math.max((pd - b.d) / 2, 0) - b.y, T = Math.max(pw, pd) / 38;
  s.push({ t: "rect", x: -T, y: pd + T * 0.4, w: pw + 2 * T, h: T * 2.2, fill: "parking" }, { t: "text", x: pw / 2, y: pd + T * 1.9, text: "Street side (assumed)", size: T, anchor: "middle" });
  s.push({ t: "rect", x: 0, y: 0, w: pw, h: pd, fill: "green", stroke: "ink", sw: T * 0.12, dash: true });
  for (const o of m.outside) s.push({ t: "rect", x: ox + o.x, y: oy + o.y, w: o.w, h: o.d, fill: o.kind === "terrace" ? "terrace" : "parking", stroke: "muted", sw: T * 0.05 });
  for (const l of ls) s.push({ t: "rect", x: ox, y: oy, w: l.width, h: l.depth, fill: l.index ? "shared" : "paper", stroke: "ink", sw: T * 0.09 });
  if (m.courtyard) s.push({ t: "rect", x: ox + m.courtyard.x, y: oy + m.courtyard.y, w: m.courtyard.w, h: m.courtyard.d, fill: "green", stroke: "ink", sw: T * 0.09 });
  s.push({ t: "text", x: ox + ls.at(-1)!.width / 2, y: oy + ls[0].depth / 2, text: `${ls.length} ${ls.length > 1 ? "floors" : "floor"}`, size: T, anchor: "middle", bold: true });
  s.push({ t: "text", x: pw / 2, y: -T * 0.7, text: len(pw), size: T, anchor: "middle" }, { t: "text", x: -T * 0.7, y: pd / 2, text: len(pd), size: T, anchor: "middle", rotate: true });
  const nx = pw + T * 1.8;
  s.push({ t: "poly", pts: [[nx, 0], [nx + T * 0.7, T * 2.2], [nx, T * 1.7], [nx - T * 0.7, T * 2.2]], fill: "ink" }, { t: "text", x: nx, y: T * 3.4, text: "N", size: T, anchor: "middle", bold: true });
  return { title: "Site sketch", alt: `Site sketch. Plot ${len(pw)} by ${len(pd)}. Not a survey.`, x: -T * 2.4, y: -T * 2.2, w: pw + T * 5.6, h: pd + T * 5.2, shapes: s };
}
/** Footprint including parking and terraces. */
export function buildingExtent(m: BuildingModel) {
  const g = above(m)[0], all = [{ x: 0, y: 0, w: Math.max(...m.levels.map((l) => l.width)), d: g.depth }, ...m.outside];
  const x = Math.min(...all.map((o) => o.x)), y = Math.min(...all.map((o) => o.y));
  return { x, y, w: Math.max(...all.map((o) => o.x + o.w)) - x, d: Math.max(...all.map((o) => o.y + o.d)) - y };
}

export interface Schedules { rooms: string[][]; openings: string[][] }
export const ROOM_HEAD = ["Room", "Floor", "Use", "Length (m)", "Width (m)", "Area (m²)", "Asked for (m²)", "Step-free asked", "Id"];
export const OPENING_HEAD = ["Type", "Room", "Floor", "Faces", "Width (m)", "Height (m)", "Sill (m)", "Id"];
export function schedules(m: BuildingModel): Schedules {
  const ix = indexModel(m);
  return {
    rooms: m.rooms.map((r) => [r.name, ix.levels.get(r.levelId)!.name, r.category, Math.max(r.w, r.d).toFixed(2), Math.min(r.w, r.d).toFixed(2), area(r).toFixed(1), r.target ? r.target.toFixed(1) : "", r.stepFree ? "Yes" : "", r.id]),
    openings: m.openings.map((o) => [o.kind === "passage" ? "Open passage" : o.kind === "door" ? "Door" : "Window", ix.rooms.get(o.roomId)!.name, ix.levels.get(o.levelId)!.name, o.other.startsWith("out:") ? FACE_NAMES[o.other.slice(4) as Face] : o.other === "court" ? "Courtyard" : ix.rooms.get(o.other)?.name ?? "", segmentLength(openingSegment(m, ix, o)!).toFixed(2), o.height.toFixed(2), o.sill.toFixed(2), o.id]),
  };
}

export interface Sheet { number: string; title: string; drawing: Drawing | null; missing?: string }
/** The drawing list. Sheets the app cannot make are listed with who must provide them. */
export function sheetList(m: BuildingModel, site: Site): Sheet[] {
  const ls = [...m.levels].sort((a, b) => a.index - b.index), out: Sheet[] = [];
  const plan = sitePlan(m, site);
  out.push({ number: "A-010", title: "Site sketch", drawing: plan, ...(plan ? {} : { missing: "You: add the plot width and depth" }) });
  ls.forEach((l, i) => { const d = floorPlan(m, l.id); out.push({ number: `A-${101 + i}`, title: d.title, drawing: d }); });
  out.push({ number: "A-190", title: "Roof plan", drawing: roofPlan(m) });
  (["N", "S", "E", "W"] as Face[]).forEach((f, i) => out.push({ number: `A-${201 + i}`, title: `${FACE_NAMES[f]} elevation`, drawing: elevation(m, f) }));
  out.push({ number: "A-301", title: "Section A-A", drawing: section(m) });
  const needs: [string, string, string][] = [["A-401", "Construction details, stairs and ramps", "Architect"], ["S-101", "Foundation plan", "Structural and geotechnical engineers"], ["S-201", "Structural frame and reinforcement", "Structural engineer"], ["F-101", "Fire safety and escape", "Fire engineer"], ["P-101", "Water and drainage", "Plumbing engineer"], ["E-101", "Electrical layout", "Electrical engineer"], ["M-101", "Ventilation and cooling", "Mechanical engineer"]];
  for (const [number, title, missing] of needs) out.push({ number, title, drawing: null, missing });
  return out;
}
