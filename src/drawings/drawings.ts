// Derives every 2D drawing and schedule from the building model. Nothing here
// stores geometry of its own, so the views cannot disagree with each other.
import { area, cell, EPS, indexModel, isHorizontal, openingSegment, recess, round, segmentLength, wallLines, type Face } from "@/model/geometry";
export { wallLines };
import { areaText, lengthText, levelText, sizeText, type Units } from "@/model/units";
import { unitsFor } from "@/model/regions";
import { emptySite, type BuildingModel, type Level, type Room, type Site } from "@/model/schema";
import { chain, dimension, label } from "./dims";
import { grain, material } from "./hatch";
import { finishOf } from "@/model/catalog";
import { eavesOf, lookOf, pitchOf, roomLook, shade } from "./look";
import { section } from "./section";
export { section } from "./section";
import { doorShapes, plantShapes, roofCourses, windowShapes } from "./facade";
import { furnish } from "./furniture";
import { footingSchedule, foundationPlan, soilProfile } from "./ground";
import { firePlan, structurePlan, ventilationPlan } from "./discipline";
import { electricalPlan, plumbingPlan } from "./mep";
import { planting, type Plant } from "./planting";
import type { Drawing, Shape, Tone } from "./shapes";

const m2 = (n: number, u: Units) => areaText(n, u);
const len = (n: number, u: Units) => lengthText(n, u);
export const FACE_NAMES: Record<Face, string> = { N: "North", S: "South", E: "East", W: "West" };

const shiftAcross = (g: { x1: number; y1: number; x2: number; y2: number }, d: number) => (isHorizontal(g) ? { ...g, y1: g.y1 + d, y2: g.y2 + d } : { ...g, x1: g.x1 + d, x2: g.x2 + d });
const size2 = (r: { w: number; d: number }, u: Units) => sizeText(r.w, r.d, u);
export function floorPlan(m: BuildingModel, levelId: string, highlight?: string, u: Units = "metric", rendered = false): Drawing {
  const ix = indexModel(m), level = ix.levels.get(levelId)!, rooms = ix.byLevel.get(levelId)!, s: Shape[] = [];
  const T = Math.min(0.6, Math.max(0.42, level.width / 45));
  if (level.index === 0) for (const o of m.outside) { s.push({ t: "rect", x: o.x, y: o.y, w: o.w, h: o.d, fill: o.kind === "terrace" ? "terrace" : "parking", stroke: "faint", sw: 0.04, dash: true }); label(s, o.name, null, o.x, o.y, o.w, o.d); }
  if (m.courtyard) { const c = m.courtyard; s.push({ t: "rect", x: c.x, y: c.y, w: c.w, h: c.d, fill: level.index <= 0 ? "green" : "paper" }); label(s, level.index <= 0 ? "Courtyard" : "Open to courtyard", m2(area(c), u), c.x, c.y, c.w, c.d); }
  const tone = (r: Room): Tone => (r.category === "wet" ? "wet" : r.role === "corridor" || r.role === "entrance" || (r.unit && r.category === "circulation") ? "shared" : "floor");
  for (const r of rooms) {
    const fill = tone(r), porch = recess(r);
    if (porch && r.open) s.push({ t: "rect", x: porch.x, y: porch.y, w: porch.w, h: porch.d, fill: "none", stroke: "muted", sw: 0.03, dash: true });
    else if (porch) { s.push({ t: "rect", x: porch.x, y: porch.y, w: porch.w, h: porch.d, fill: "terrace", stroke: "muted", sw: 0.05 }); label(s, porchName(r, level), null, porch.x, porch.y, porch.w, porch.d); }
    s.push({ t: "rect", x: r.x, y: r.y, w: r.w, h: r.d, fill, id: r.id, ...(rendered && finishOf(roomLook(m, r).floor) ? { paint: shade(finishOf(roomLook(m, r).floor)!.color, 1.45) } : {}) });
    if (rendered) { const f = finishOf(roomLook(m, r).floor); if (f) s.push(...grain({ x: r.x, y: r.y, w: r.w, h: r.d }, { ...f, color: shade(f.color, 1.45), line: shade(f.line ?? f.color, 1.3) }, 1.6)); }
    if (r.role === "stair") {
      const alongX = r.w > r.d, n = 12, run = (alongX ? r.w : r.d) - 0.9;
      for (let i = 0; i <= n; i++) { const p = 0.45 + (i * run) / n; s.push(alongX ? { t: "line", x1: r.x + p, y1: r.y + 0.15, x2: r.x + p, y2: r.y + r.d - 0.15, stroke: "faint", sw: 0.03 } : { t: "line", x1: r.x + 0.15, y1: r.y + p, x2: r.x + r.w - 0.15, y2: r.y + p, stroke: "faint", sw: 0.03 }); }
    }
    if (r.role === "lift") s.push({ t: "line", x1: r.x, y1: r.y, x2: r.x + r.w, y2: r.y + r.d, stroke: "faint", sw: 0.03 }, { t: "line", x1: r.x + r.w, y1: r.y, x2: r.x, y2: r.y + r.d, stroke: "faint", sw: 0.03 });
  }
  for (const f of furnish(m, ix, level)) s.push({ layer: "furniture", t: "rect", x: f.x, y: f.y, w: f.w, h: f.d, fill: f.kind === "rug" ? "shared" : f.kind === "white" ? "paper" : "furniture", ...(rendered && f.color ? { paint: shade(f.color, 1.25) } : {}), stroke: "faint", sw: 0.02, through: true });
  if (highlight && ix.rooms.get(highlight)?.levelId === levelId) { const r = ix.rooms.get(highlight)!; s.push({ t: "rect", x: r.x, y: r.y, w: r.w, h: r.d, fill: "none", stroke: "accent", sw: 0.3 }); }
  const walls = wallLines(m, ix, level);
  // Walls are two graphite lines with a pale fill between them. The ink is laid first everywhere so corners and T-joins merge.
  const reach = (g: { x1: number; y1: number; x2: number; y2: number }, e: number) => (isHorizontal(g) ? { ...g, x1: Math.min(g.x1, g.x2) - e, x2: Math.max(g.x1, g.x2) + e } : { ...g, y1: Math.min(g.y1, g.y2) - e, y2: Math.max(g.y1, g.y2) + e });
  const WALL_IN = 0.16, WALL_OUT = 0.32, OUTLINE = 0.05;
  for (const [set, th] of [[walls.inside, WALL_IN], [walls.outside, WALL_OUT]] as const) for (const w of set) s.push({ t: "line", ...reach(w.seg, (th + OUTLINE) / 2), stroke: "ink", sw: th + OUTLINE * 2 });
  for (const [set, th] of [[walls.inside, WALL_IN], [walls.outside, WALL_OUT]] as const) for (const w of set) s.push({ t: "line", ...reach(w.seg, th / 2), stroke: "poche", sw: th });
  for (const o of m.openings) {
    if (o.levelId !== levelId) continue;
    const g = openingSegment(m, ix, o); if (!g) continue;
    const out = o.other.startsWith("out:") || o.other === "court", t = (out ? WALL_OUT : WALL_IN) + OUTLINE * 2 + 0.02;
    if (o.kind === "window") { s.push({ t: "line", ...g, stroke: "floor", sw: t }, ...[-1, 0, 1].map((k): Shape => ({ t: "line", ...shiftAcross(g, k * (t / 2 - 0.02)), stroke: "ink", sw: k === 0 ? 0.03 : 0.035, ...(k === 0 ? { id: o.id } : {}) }))); continue; }
    s.push({ t: "line", ...g, stroke: "floor", sw: t });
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
  for (const r of rooms) if (r.role !== "stair" && r.role !== "lift") label(s, (r.name.includes(": ") ? r.name.split(": ")[1] : r.name).toUpperCase(), r.w * r.d > 3 ? [size2(r, u), m2(area(r), u)] : null, r.x, r.y, r.w, r.d);
  const ext = level.index === 0 ? m.outside : [];
  const x0 = Math.min(0, ...ext.map((o) => o.x)), y0 = Math.min(0, ...ext.map((o) => o.y)), x1 = Math.max(level.width, ...ext.map((o) => o.x + o.w)), y1 = Math.max(level.depth, ...ext.map((o) => o.y + o.d));
  // Wall-to-wall lengths along the south and west edges, then the overall size.
  const edge = rooms.map(cell), south = [...new Set(edge.filter((c) => Math.abs(c.y + c.d - level.depth) < EPS).flatMap((c) => [c.x, c.x + c.w]).map((v) => round(v, 2)))].sort((a, b) => a - b), west = [...new Set(edge.filter((c) => c.x < EPS).flatMap((c) => [c.y, c.y + c.d]).map((v) => round(v, 2)))].sort((a, b) => a - b);
  chain(s, south, true, y1 + T * 1.0, T * 0.8, u); chain(s, west, false, x0 - T * 1.0, T * 0.8, u);
  dimension(s, 0, y1 + T * 3.6, level.width, y1 + T * 3.6, len(level.width, u), T);
  dimension(s, x0 - T * 3.6, 0, x0 - T * 3.6, level.depth, len(level.depth, u), T);
  const nx = x1 + T * 2.6;
  s.push({ t: "poly", pts: [[nx, y0], [nx + T * 0.7, y0 + T * 2.2], [nx, y0 + T * 1.7], [nx - T * 0.7, y0 + T * 2.2]], fill: "ink" }, { t: "text", x: nx, y: y0 + T * 3.5, text: "N", size: T, anchor: "middle", bold: true });
  const pad = T * 6;
  // Areas an architect puts on every plan: this floor, all floors above ground, and the ground floor footprint.
  const sum = (id: string) => (ix.byLevel.get(id) ?? []).reduce((n, r) => n + area(r), 0), above = m.levels.filter((l) => l.index >= 0), here = sum(level.id), whole = above.reduce((n, l) => n + sum(l.id), 0), ground = m.levels.find((l) => l.index === 0);
  const facts: [string, string][] = [[`${level.name} area`, m2(here, u)], ["All floors above ground", m2(whole, u)], ...(ground ? [["Ground floor footprint", m2(sum(ground.id), u)] as [string, string]] : [])];
  facts.forEach(([k, v], i) => s.push({ t: "text", x: 0, y: y1 + T * 6.4 + i * T * 1.3, text: `${k}: ${v}`, size: T * 0.9, bold: i === 0, tone: i === 0 ? "ink" : "muted" }));
  // Title-block line and a scale bar, so the sheet reads as a drawing and the size can be checked by eye.
  const sheetNo = "A-10" + (m.levels.slice().sort((a, b) => a.index - b.index).findIndex((l) => l.id === level.id) + 1), by = y1 + T * 6.4 + facts.length * T * 1.3 + T * 0.4;
  const sheetLine = `${sheetNo} · ${level.name.toUpperCase()} PLAN · DIMENSIONS IN ${u === "imperial" ? "FEET AND INCHES" : "METRES"} · CONCEPT, NOT FOR CONSTRUCTION`;
  s.push({ layer: "labels", t: "text", x: 0, y: by, text: sheetLine, size: T * 0.6, tone: "muted" });
  const marks = u === "imperial" ? [0, 5, 10, 20] : [0, 1, 3, 5], unit = u === "imperial" ? 0.3048 : 1, sy = by + T * 1.3;
  marks.forEach((v, i) => {
    const a = v * unit, b = marks[i + 1] === undefined ? a : marks[i + 1] * unit;
    if (b > a) s.push({ t: "rect", x: a, y: sy, w: b - a, h: T * 0.25, fill: i % 2 === 0 ? "ink" : "paper", stroke: "ink", sw: 0.02 });
    s.push({ layer: "labels", t: "text", x: a, y: sy + T * 1.0, text: String(v) + (i === marks.length - 1 ? (u === "imperial" ? " ft" : " m") : ""), size: T * 0.6, tone: "muted", anchor: "middle" });
  });
  return { title: `${level.name} plan`, alt: `${level.name} plan with ${rooms.length} spaces, ${len(level.width, u)} by ${len(level.depth, u)}. Each room shows its size and area.`, x: x0 - pad, y: y0 - T, w: Math.max(x1 - x0 + pad + T * 4.4, sheetLine.length * T * 0.6 * 0.62 + pad), h: y1 - y0 + T * 10.8 + facts.length * T * 1.3, shapes: s };
}

/** Name for the covered space in front of a room. */
export const porchName = (r: Room, level: Pick<Level, "index">) => (level.index > 0 ? "Balcony" : r.role === "entrance" ? "Porch" : "Veranda");

export const pitched = (m: BuildingModel) => m.roof !== "flat";
const topLevel = (m: BuildingModel) => m.levels.reduce((a, b) => (b.index > a.index ? b : a));
export const roofRise = (m: BuildingModel) => { const top = topLevel(m), c = m.courtyard; return m.roof === "flat" ? 0.4 : c ? Math.min(3.5, Math.min(c.x, c.y, top.depth - c.y - c.d) * pitchOf(m) * 0.625) : Math.min((top.depth / 2) * pitchOf(m), 8); };
/** A smaller gable over the front room that stands forward of its neighbours. */
export function frontGable(m: BuildingModel): { x: number; w: number; rise: number } | null {
  const top = topLevel(m); if (!pitched(m) || m.courtyard) return null;
  const front = m.rooms.filter((r) => r.levelId === top.id && r.strip === "S"); if (!front.some((r) => r.setback)) return null;
  const r = front.filter((r) => !r.setback && r.w >= 2.8 && r.w <= 7.5 && r.w < top.width * 0.62 && r.role === "room").sort((a, b) => b.w - a.w)[0];
  return r ? { x: r.x, w: r.w, rise: Math.min(r.w * 0.34, roofRise(m) * 0.88) } : null;
}
/** Low roofs over parts of a floor that reach past the floor above. */
export function leanTos(m: BuildingModel): { x: number; w: number; z: number; rise: number }[] {
  const ls = m.levels.filter((l) => l.index >= 0).sort((a, b) => a.index - b.index); if (!pitched(m) || m.courtyard) return [];
  return ls.slice(0, -1).flatMap((l, i) => { const w = l.width - ls[i + 1].width; return w > 0.3 ? [{ x: ls[i + 1].width, w, z: l.elevation + l.height, rise: Math.min(0.75, w * 0.3) }] : []; });
}
const above = (m: BuildingModel) => m.levels.filter((l) => l.index >= 0).sort((a, b) => a.index - b.index);

/** "Match the style" becomes the kind of opening that belongs to it. */
export type WindowKind = "casement" | "sliding" | "picture" | "louvre" | "grid";
export type DoorKind = "panel" | "glazed" | "plain" | "sliding";
export const windowKind = (s: string, d?: { grid?: boolean; frameBox?: boolean; fins?: boolean }): WindowKind => (s === "auto" ? (d?.grid ? "grid" : d?.frameBox ? "sliding" : "casement") : ["casement", "sliding", "picture", "louvre", "grid"].includes(s) ? (s as WindowKind) : "casement");
export const doorKind = (s: string): DoorKind => (["glazed", "plain", "sliding"].includes(s) ? (s as DoorKind) : "panel");
export function elevation(m: BuildingModel, face: Face, u: Units = "metric"): Drawing {
  const ix = indexModel(m), s: Shape[] = [], ls = above(m), ns = face === "N" || face === "S", ground = ls[0], top = ls.at(-1)!;
  const span = ns ? ground.width : ground.depth, mirror = face === "N" || face === "E", rise = roofRise(m), H = top.elevation + top.height;
  const X = (a: number, w = 0) => (mirror ? span - a - w : a);
  const size = Math.min(0.9, Math.max(0.4, span / 40));
  const rw = ns ? top.width : top.depth;
  const o = eavesOf(m), court = m.courtyard, hip = m.roof === "hip" || !!court, look = lookOf(m), roofPaint = look ? { paint: look.outside.roof.color } : {}, trim = look ? { paint: look.style.detail.steel ? "#a9a7a1" : shade(look.outside.wall.color, 0.86) } : {};
  const wallPaint = (l: Level) => (look ? { paint: look.outside[look.style.accentGround && l.index === 0 ? "accent" : "wall"].color } : {});
  // Lawn, then trees that stand behind the building.
  const W0 = Math.max(...m.levels.map((l) => l.width)), D0 = ground.depth, plants = planting(m);
  const along = (p: Plant) => X(ns ? p.x : p.y), inFront = (p: Plant) => (ns ? (face === "S" ? p.y > D0 / 2 : p.y < D0 / 2) : face === "E" ? p.x > W0 / 2 : p.x < W0 / 2);
  const seen = plants.filter((p) => p.tree && along(p) > -1.5 && along(p) < span + 1.5).sort((p, q) => p.h - q.h);
  s.push({ t: "rect", x: -2, y: 0, w: span + 3.5, h: 0.9, fill: "green" });
  for (const p of seen.filter((p) => !inFront(p))) s.push(...plantShapes(p, along(p)));
  if (m.roof !== "flat") {
    const inset = court ? (ns ? court.x : court.y) / 2 : hip ? Math.min(top.depth / 2, top.width / 2, rw / 2) : ns ? 0 : rw / 2, x = X(0, rw);
    const pts: [number, number][] = [[x - o, -H], [x + (ns && !hip ? -o : inset), -H - rise], [x + rw - (ns && !hip ? -o : inset), -H - rise], [x + rw + o, -H]], gable = !ns && !hip;
    s.push({ t: "poly", pts, fill: gable ? "wallAlt" : "roof", ...(gable ? wallPaint(top) : roofPaint), stroke: "ink", sw: 0.05 });
    if (!gable) s.push(...roofCourses(pts, rise, look ? shade(look.outside.roof.color, 0.72) : undefined));
    // The roof edge is seen as a band that runs up both slopes of a gable.
    else if (look) { const t = 0.22, [a, b, , d] = pts; s.push({ t: "poly", pts: [a, b, d, [d[0] - t * 1.6, d[1]], [b[0], b[1] + t * 1.5], [a[0] + t * 1.6, a[1]]], fill: "roof", ...roofPaint, stroke: "ink", sw: 0.03 }); }
    s.push({ t: "rect", x: x - o, y: -H - 0.14, w: rw + 2 * o, h: 0.14, fill: "frame", ...(look ? { paint: shade(look.outside.roof.color, 0.8) } : {}), stroke: "ink", sw: 0.03 });
    for (const t of leanTos(m)) {
      if (ns) { const n = X(t.x, t.w), far = mirror ? n - o : n + t.w + o, near = mirror ? n + t.w : n; s.push({ t: "poly", pts: [[near, -t.z], [near, -t.z - t.rise], [far, -t.z]], fill: "roof", ...roofPaint, stroke: "ink", sw: 0.05 }); }
      else if (face === "E") { const n = Math.min(t.w, span / 2.2); s.push({ t: "poly", pts: [[-o, -t.z], [n, -t.z - t.rise], [span - n, -t.z - t.rise], [span + o, -t.z]], fill: "roof", ...roofPaint, stroke: "ink", sw: 0.05 }); }
    }
  }
  for (const l of [...ls].reverse()) {
    const w = ns ? l.width : l.depth, isTop = l === top, cap = isTop && m.roof === "flat" ? rise : 0;
    s.push({ t: "rect", x: X(0, w), y: -(l.elevation + l.height + cap), w, h: l.height + cap, fill: l.index > 0 ? "wallAlt" : "wall", ...wallPaint(l), stroke: "ink", sw: 0.05 });
    if (look) s.push(...grain({ x: X(0, w), y: -(l.elevation + l.height + cap), w, h: l.height + cap }, look.outside[look.style.accentGround && l.index === 0 ? "accent" : "wall"], Math.max(1, span / 26)));
    const next = ls[ls.indexOf(l) + 1];
    if (next && m.roof === "flat" && ns && l.width - next.width > 0.3) s.push({ t: "rect", x: X(next.width, l.width - next.width), y: -(l.elevation + l.height + 0.4), w: l.width - next.width, h: 0.4, fill: l.index > 0 ? "wallAlt" : "wall", ...wallPaint(l), stroke: "ink", sw: 0.05 });
    // A band at each floor and a cap on a flat roof, so the building has horizontal lines like a real one.
    if (l.index > 0) s.push({ t: "rect", x: X(0, w) - 0.08, y: -l.elevation - (look?.style.band ?? 0.18) / 2, w: w + 0.16, h: look?.style.band ?? 0.18, fill: "frame", ...trim, stroke: "ink", sw: 0.03 });
    if (isTop && m.roof === "flat") s.push({ t: "rect", x: X(0, w) - 0.15, y: -(l.elevation + l.height + cap) - 0.1, w: w + 0.3, h: 0.12, fill: "frame", ...(look ? { paint: shade(look.outside.frame.color, 1.05) } : {}), stroke: "ink", sw: 0.03 });
    // Contemporary buildings read as a box in a frame.
    if (isTop && look?.style.detail.frameBox && m.roof === "flat") { const paint = shade(look.outside.wall.color, 1.5), z0 = l.elevation, zt = l.elevation + l.height + cap; for (const q of [{ x: X(0, w) - 0.3, y: -zt - 0.05, w: w + 0.6, h: 0.42 }, { x: X(0, w) - 0.3, y: -zt, w: 0.34, h: zt - z0 }, { x: X(0, w) + w - 0.04, y: -zt, w: 0.34, h: zt - z0 }, ...(l.index > 0 ? [{ x: X(0, w) - 0.3, y: -z0 - 0.16, w: w + 0.6, h: 0.32 }] : [])]) s.push({ t: "rect", ...q, fill: "frame", paint, stroke: "ink", sw: 0.03 }); }
    if (isTop && m.roof !== "flat") s.push({ t: "rect", x: X(0, w), y: -H, w, h: 0.3, fill: "shade", ...(look ? { paint: shade(wallPaint(l).paint!, 0.72) } : {}) });
  }
  const gw = ns ? ground.width : ground.depth;
  s.push({ t: "rect", x: X(0, gw), y: -0.45, w: gw, h: 0.45, fill: "plinth", ...(look ? { paint: "#98938a" } : {}), stroke: "ink", sw: 0.03 });
  // Porches, verandas and balconies: a shaded back wall with posts in front.
  const open = m.rooms.flatMap((r) => { const p = recess(r), l = ix.levels.get(r.levelId)!; return p && l.index >= 0 ? [{ r, p, l }] : []; }), posts: Shape[] = [];
  for (const { r, p, l } of open) {
    const onFace = (r.strip === "S") === (face === "S") && ns, end = face === "W" ? p.x < EPS : face === "E" && Math.abs(p.x + p.w - l.width) < EPS;
    if (!onFace && !end) continue;
    const a = ns ? p.x : p.y, w = ns ? p.w : p.d, x = X(a, w), z = l.elevation, h = l.height - 0.3;
    const back = look?.outside[r.open ? "wall" : "accent"];
    s.push({ t: "rect", x, y: -(z + h), w, h, fill: ns ? "timber" : "shade", ...(back ? { paint: shade(back.color, ns ? 0.9 : 0.6) } : {}), stroke: "ink", sw: 0.04 }); if (back && ns) s.push(...grain({ x, y: -(z + h), w, h }, back, Math.max(1, span / 26)));
    // An open notch has no posts and no rail: only a shadow down one side.
    if (r.open) { if (ns) s.push({ t: "rect", x, y: -(z + h), w: Math.min(0.35, w / 6), h, fill: "shade", paint: shade(back?.color ?? "#a89a86", 0.65) }); continue; }
    if (ns) s.push({ t: "rect", x, y: -(z + h), w, h: 0.45, fill: "shade", ...(back ? { paint: shade(back.color, 0.6) } : {}) });
    const n = ns ? (look?.style.detail.frameBox && w < 7.5 ? 1 : Math.max(1, Math.round(w / 3.2))) : 0;
    const post = look ? { paint: look.style.detail.fins ? "#8a5a34" : look.style.detail.steel || look.style.detail.frameBox ? look.outside.frame.color : shade(look.outside.wall.color, 1.05) } : {};
    for (let i = 1; i < n; i++) posts.push({ t: "rect", x: x + (i * w) / n - 0.09, y: -(z + h), w: 0.18, h, fill: "wallAlt", ...post, stroke: "ink", sw: 0.03 });
    if (ns && look?.style.detail.arches && n) for (let i = 0; i < n; i++) { const a0 = x + (i * w) / n, b0 = x + ((i + 1) * w) / n, r0 = (b0 - a0) / 2, up = Math.min(r0, h * 0.32), y0 = -(z + h), arc: [number, number][] = Array.from({ length: 17 }, (_, k) => { const t = (k / 16) * Math.PI; return [b0 - r0 + r0 * Math.cos(t), y0 + 0.18 + up - up * Math.sin(t)]; }); posts.push({ t: "poly", pts: [[a0, y0], [b0, y0], ...arc], fill: "wallAlt", ...post, stroke: "ink", sw: 0.03 }); }
    // Upright timber screens give shade on the sunny part of a porch.
    if (ns && look?.style.detail.fins && w > 2) { const sw = Math.min(1.6, w * 0.32); for (let q = 0; q < sw; q += 0.16) posts.push({ t: "rect", x: x + 0.12 + q, y: -(z + h), w: 0.07, h, fill: "timber", paint: "#9a683e", stroke: "ink", sw: 0.012 }); }
    if (l.index > 0) { posts.push({ t: "rect", x, y: -(z + 1.08), w, h: 0.07, fill: "ink" }); if (m.levels.length <= 12) for (let i = 1, c = Math.round(w / 0.3); i < c; i++) posts.push({ t: "line", x1: x + (i * w) / c, y1: -(z + 1.05), x2: x + (i * w) / c, y2: -z, stroke: "ink", sw: 0.025 }); }
  }
  for (const o of m.openings) {
    if (o.other !== `out:${face}`) continue;
    const g = openingSegment(m, ix, o), l = ix.levels.get(o.levelId)!; if (!g || l.index < 0) continue;
    const a = ns ? g.x1 : g.y1, w = segmentLength(g), y = -(l.elevation + o.sill + o.height);
    const main = o.kind === "door" && l.index === 0 && ix.rooms.get(o.roomId)?.role === "entrance", px = X(a, w), d = look?.style.detail, frame = look?.outside.frame.color;
    if (o.kind !== "window") s.push(...doorShapes(px, y, w, o.height, o.id, l.index === 0 && o.sill === 0, frame, look?.outside.door.color, doorKind(o.style)));
    else { if (d?.shutters && o.sill > 0.3) for (const q of [px - w * 0.24 - 0.04, px + w + 0.04]) s.push(...material({ x: q, y, w: w * 0.24, h: o.height }, "slatwall", 0.7).map((k) => (k.t === "rect" ? { ...k, paint: look!.outside.door.color, stroke: "ink" as const, sw: 0.02 } : k.t === "path" ? { ...k, ink: shade(look!.outside.door.color, 0.7) } : k))); s.push(...windowShapes(px, y, w, o.height, o.id, o.sill > 0.3, frame, windowKind(o.style, d))); }
    if (main && d?.steel) s.push({ t: "rect", x: px - 0.6, y: y - 0.42, w: w + 1.2, h: 0.14, fill: "ink", paint: "#26282a" }, { t: "line", x1: px - 0.5, y1: y - 0.4, x2: px - 0.1, y2: y - 1.1, stroke: "ink", sw: 0.03 }, { t: "line", x1: px + w + 0.5, y1: y - 0.4, x2: px + w + 0.1, y2: y - 1.1, stroke: "ink", sw: 0.03 });
  }
  s.push(...posts);
  const f = face === "S" ? frontGable(m) : null;
  if (f) s.push({ t: "poly", pts: [[f.x - 0.4, -H], [f.x + f.w / 2, -H - f.rise - 0.1], [f.x + f.w + 0.4, -H]], fill: "roof", ...roofPaint, stroke: "ink", sw: 0.05 }, { t: "poly", pts: [[f.x, -H], [f.x + f.w / 2, -H - f.rise + 0.12], [f.x + f.w, -H]], fill: "wallAlt", ...wallPaint(top), stroke: "ink", sw: 0.03 });
  // Trees in front of the building and low shrubs along its foot.
  for (const p of seen.filter((p) => inFront(p) && (along(p) < 0 || along(p) > span))) s.push(...plantShapes(p, along(p)));
  if (face === "S") for (const p of plants.filter((p) => !p.tree && p.y > D0 && p.y < D0 + 1.4)) s.push(...plantShapes(p, p.x));
  s.push({ t: "line", x1: -1.5, y1: 0, x2: span + 1.5, y2: 0, stroke: "ink", sw: 0.1 });
  let lastY = Infinity;
  for (const z of [...ls.map((l) => l.elevation), H]) { if (lastY - -z < size * 1.2) continue; lastY = -z; s.push({ t: "line", x1: span + 0.8, y1: -z, x2: span + 1.6, y2: -z, stroke: "muted", sw: 0.03 }, { t: "text", x: span + 1.8, y: -z + size * 0.35, text: levelText(z, u), size }); }
  return { title: `${FACE_NAMES[face]} elevation`, alt: `${FACE_NAMES[face]} elevation. ${ls.length} floors above ground, ${len(H, u)} to the top of the walls.`, x: -2, y: -H - rise - 1, w: span + 3.8 + size * 4.2, h: H + rise + 2.2, shapes: s };
}

export function roofPlan(m: BuildingModel, u: Units = "metric"): Drawing {
  const s: Shape[] = [], ls = above(m), g = ls[0], top = ls.at(-1)!, T = Math.max(0.42, g.width / 45);
  for (const l of ls) s.push({ t: "rect", x: 0, y: 0, w: l.width, h: l.depth, fill: l === top ? "roof" : "shared", ...(l === top && lookOf(m) ? { paint: lookOf(m)!.outside.roof.color } : {}), stroke: "ink", sw: 0.08 });
  if (m.courtyard) s.push({ t: "rect", x: m.courtyard.x, y: m.courtyard.y, w: m.courtyard.w, h: m.courtyard.d, fill: "green", stroke: "ink", sw: 0.08 });
  const D = top.depth, W = top.width, f = frontGable(m), c = m.courtyard;
  if (f) s.push({ t: "line", x1: f.x + f.w / 2, y1: D, x2: f.x + f.w / 2, y2: D / 2, stroke: "ink", sw: 0.05 }, { t: "line", x1: f.x, y1: D, x2: f.x + f.w / 2, y2: D / 2 + 0.3, stroke: "ink", sw: 0.05 }, { t: "line", x1: f.x + f.w, y1: D, x2: f.x + f.w / 2, y2: D / 2 + 0.3, stroke: "ink", sw: 0.05 });
  if (m.roof !== "flat" && c) s.push({ t: "rect", x: c.x / 2, y: c.y / 2, w: (W + c.w) / 2, h: (D + c.d) / 2, fill: "none", stroke: "ink", sw: 0.06 });
  if (m.roof !== "flat" && !m.courtyard) {
    const i = m.roof === "hip" ? Math.min(D, W) / 2 : 0;
    s.push({ t: "line", x1: i, y1: D / 2, x2: W - i, y2: D / 2, stroke: "ink", sw: 0.06 });
    if (i) for (const [a, b, c] of [[0, 0, i], [0, D, i], [W, 0, W - i], [W, D, W - i]]) s.push({ t: "line", x1: a, y1: b, x2: c, y2: D / 2, stroke: "ink", sw: 0.06 });
  }
  s.push({ t: "text", x: W / 2, y: D / 4 + T / 2, text: m.roof === "flat" ? "Flat roof. Falls and outlets to be designed." : `${m.roof === "gable" ? "Gable" : "Hipped"} roof. Pitch and drainage to be designed.`, size: Math.min(T, W / 26), anchor: "middle" });
  dimension(s, 0, g.depth + T * 1.6, g.width, g.depth + T * 1.6, len(g.width, u), T);
  return { title: "Roof plan", alt: `Roof plan, ${m.roof} roof.`, x: -T, y: -T, w: g.width + 2 * T, h: g.depth + T * 5, shapes: s };
}

/** House placed centrally on the plot. Boundaries come only from sizes the user gave. */
export function sitePlan(m: BuildingModel, site: Site): Drawing | null {
  const { plotWidth: pw, plotDepth: pd } = site; if (!pw || !pd) return null;
  const u = unitsFor(site.country), s: Shape[] = [], ls = above(m), b = buildingExtent(m), ox = (pw - b.w) / 2 - b.x, oy = Math.max((pd - b.d) / 2, 0) - b.y, T = Math.max(pw, pd) / 38;
  s.push({ t: "rect", x: -T, y: pd + T * 0.4, w: pw + 2 * T, h: T * 2.2, fill: "parking" }, { t: "text", x: pw / 2, y: pd + T * 1.9, text: "Street side (assumed)", size: T, anchor: "middle" });
  s.push({ t: "rect", x: 0, y: 0, w: pw, h: pd, fill: "green", stroke: "ink", sw: T * 0.12, dash: true });
  for (const o of m.outside) s.push({ t: "rect", x: ox + o.x, y: oy + o.y, w: o.w, h: o.d, fill: o.kind === "terrace" ? "terrace" : "parking", stroke: "muted", sw: T * 0.05 });
  for (const l of ls) s.push({ t: "rect", x: ox, y: oy, w: l.width, h: l.depth, fill: l.index ? "shared" : "paper", stroke: "ink", sw: T * 0.09 });
  if (m.courtyard) s.push({ t: "rect", x: ox + m.courtyard.x, y: oy + m.courtyard.y, w: m.courtyard.w, h: m.courtyard.d, fill: "green", stroke: "ink", sw: T * 0.09 });
  s.push({ t: "text", x: ox + ls.at(-1)!.width / 2, y: oy + ls[0].depth / 2, text: `${ls.length} ${ls.length > 1 ? "floors" : "floor"}`, size: T, anchor: "middle", bold: true });
  s.push({ t: "text", x: pw / 2, y: -T * 0.7, text: len(pw, u), size: T, anchor: "middle" }, { t: "text", x: -T * 0.7, y: pd / 2, text: len(pd, u), size: T, anchor: "middle", rotate: true });
  const nx = pw + T * 1.8;
  s.push({ t: "poly", pts: [[nx, 0], [nx + T * 0.7, T * 2.2], [nx, T * 1.7], [nx - T * 0.7, T * 2.2]], fill: "ink" }, { t: "text", x: nx, y: T * 3.4, text: "N", size: T, anchor: "middle", bold: true });
  return { title: "Site sketch", alt: `Site sketch. Plot ${len(pw, u)} by ${len(pd, u)}. Not a survey.`, x: -T * 2.4, y: -T * 2.2, w: pw + T * 5.6, h: pd + T * 5.2, shapes: s };
}
/** Footprint including parking and terraces. */
export function buildingExtent(m: BuildingModel) {
  const g = above(m)[0], all = [{ x: 0, y: 0, w: Math.max(...m.levels.map((l) => l.width)), d: g.depth }, ...m.outside];
  const x = Math.min(...all.map((o) => o.x)), y = Math.min(...all.map((o) => o.y));
  return { x, y, w: Math.max(...all.map((o) => o.x + o.w)) - x, d: Math.max(...all.map((o) => o.y + o.d)) - y };
}

export interface Schedules { rooms: string[][]; openings: string[][]; footings: string[][] }
export const ROOM_HEAD = ["Room", "Floor", "Use", "Length (m)", "Width (m)", "Area (m²)", "Asked for (m²)", "Step-free asked", "Id"];
export const OPENING_HEAD = ["Type", "Room", "Floor", "Faces", "Width (m)", "Height (m)", "Sill (m)", "Id"];
export function schedules(m: BuildingModel, site: Site = emptySite()): Schedules {
  const ix = indexModel(m);
  return {
    footings: footingSchedule(m, site),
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
  const u = unitsFor(site.country);
  ls.forEach((l, i) => { const d = floorPlan(m, l.id, undefined, u); out.push({ number: `A-${101 + i}`, title: d.title, drawing: d }); });
  out.push({ number: "A-190", title: "Roof plan", drawing: roofPlan(m, u) });
  (["N", "S", "E", "W"] as Face[]).forEach((f, i) => out.push({ number: `A-${201 + i}`, title: `${FACE_NAMES[f]} elevation`, drawing: elevation(m, f, u) }));
  out.push({ number: "A-301", title: "Section A-A", drawing: section(m, u, site) });
  out.push({ number: "S-101", title: "Foundation plan (concept)", drawing: foundationPlan(m, site) }, { number: "S-102", title: "Soil profile", drawing: soilProfile(m, site) });
  // Floors with the same rooms in the same places share one services sheet.
  const groups: Level[][] = [];
  for (const l of ls.filter((l) => l.index >= 0)) { const sig = (x: Level) => m.rooms.filter((r) => r.levelId === x.id).map((r) => `${r.name}|${r.x}|${r.y}|${r.w}|${r.d}`).join(";"), g = groups.at(-1); if (g && sig(g[0]) === sig(l)) g.push(l); else groups.push([l]); }
  groups.forEach((g, i) => { const range = g.length > 1 ? `${g[0].name} to ${g.at(-1)!.name}` : g[0].name; for (const [prefix, first, what, make] of [["P", 101, "plumbing", plumbingPlan], ["E", 101, "electrical", electricalPlan], ["S", 201, "structure", structurePlan], ["F", 101, "fire escape", firePlan], ["M", 101, "ventilation", ventilationPlan]] as const) { const d = make(m, site, g[0].id); out.push({ number: `${prefix}-${first + i}`, title: `${range} ${what}`, drawing: { ...d, title: `${range} ${what}` } }); } });
  const needs: [string, string, string][] = [["A-401", "Construction details, stairs and ramps", "Architect"], ["S-301", "Reinforcement and connection details", "Structural engineer"], ["F-201", "Fire ratings, sprinklers, alarm and smoke control", "Fire engineer"], ["M-201", "Duct and cooling design", "Mechanical engineer"]];
  for (const [number, title, missing] of needs) out.push({ number, title, drawing: null, missing });
  return out;
}
