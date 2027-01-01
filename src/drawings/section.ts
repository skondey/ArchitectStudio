// The cut through the building and the ground, and the slab and footing detail
// on the foundation sheet. Rooms, floors, doors and windows come from the
// model. Footings and floor slabs use the concept sizing. The build-up of the
// ground slab and the wall thicknesses are usual ones, and are labelled so.
import { designFoundation, type Foundation } from "@/engineering/foundation";
import { designFrame } from "@/engineering/structure";
import { finishOf } from "@/model/catalog";
import { EPS, indexModel, isHorizontal, openingSegment } from "@/model/geometry";
import { emptySite, type BuildingModel, type Room, type Site } from "@/model/schema";
import { lengthText, levelText, type Units } from "@/model/units";
import { label } from "./dims";
import { roofRise } from "./drawings";
import { earthLayers, GROUND_DROP, SLAB_LAYERS, type EarthLayer } from "./earth";
import { material } from "./hatch";
import { eavesOf, lookOf, roomLook, shade } from "./look";
import type { Drawing, Shape } from "./shapes";

const OUTER = 0.225, INNER = 0.15, BUILD = SLAB_LAYERS.reduce((n, l) => n + l.thick, 0);
/** Where the cut goes when nobody has moved it: through the first stair, or the middle. */
export const defaultCut = (m: BuildingModel) => { const s = m.rooms.find((r) => r.role === "stair"); return s ? s.x + s.w / 2 : Math.min(...m.levels.map((l) => l.width)) / 2; };
const short = (l: EarthLayer) => `${l.from.toFixed(2)} to ${l.to.toFixed(2)} m  ${l.name.length > 34 ? `${l.name.slice(0, 33)}…` : l.name}${l.assumed ? " (assumed)" : ""}`;

/** Soil with the ground slab and the footings in it. Works for the section and for the detail. */
function ground(s: Shape[], a: { x0: number; x1: number; from: number; to: number; base: number; bottom: number }, layers: EarthLayer[], pads: { x: number; size: number; thick: number; column: number }[], f: Foundation, floorZ: number, scale: number) {
  const top = GROUND_DROP;
  for (const l of layers) { const y = top + l.from, h = Math.min(l.to, a.bottom - top) - l.from; if (h > 0) s.push(...material({ x: a.x0, y, w: a.x1 - a.x0, h }, l.finish, scale)); }
  for (const l of layers.slice(1)) s.push({ t: "line", x1: a.x0, y1: top + l.from, x2: a.x1, y2: top + l.from, stroke: "muted", sw: 0.02 });
  // Grass and the ground line outside the building.
  for (const [p, q] of [[a.x0, a.from - OUTER / 2], [a.to + OUTER / 2, a.x1]]) if (q > p) s.push({ t: "rect", x: p, y: top - 0.05, w: q - p, h: 0.07, fill: "green", paint: "#7d9a55" }, { t: "line", x1: p, y1: top, x2: q, y2: top, stroke: "ink", sw: 0.05 });
  const under = floorZ + BUILD;
  if (f.raft) s.push(...material({ x: a.from - 0.6, y: a.base - 0.45, w: a.to - a.from + 1.2, h: 0.45 }, "rc", scale, true));
  for (const p of pads) {
    const y0 = a.base - (f.raft ? 0.45 : p.thick);
    if (!f.raft) s.push({ t: "rect", x: p.x - p.size / 2 - 0.05, y: a.base, w: p.size + 0.1, h: 0.05, fill: "paper", paint: "#d6d3cb", stroke: "ink", sw: 0.012 }, ...material({ x: p.x - p.size / 2, y: y0, w: p.size, h: p.thick }, "rc", scale, true));
    if (y0 > under - 0.3) s.push(...material({ x: p.x - p.column / 2, y: under - 0.42, w: p.column, h: y0 - under + 0.42 }, "rc", scale, true));
    // Main bars near the bottom of the pad, as a symbol only.
    if (!f.raft) { s.push({ t: "line", x1: p.x - p.size / 2 + 0.07, y1: a.base - 0.08, x2: p.x + p.size / 2 - 0.07, y2: a.base - 0.08, stroke: "ink", sw: 0.02 }); const dots: [number, number][][] = []; for (let x = p.x - p.size / 2 + 0.12; x < p.x + p.size / 2 - 0.08; x += 0.2) dots.push([[x - 0.014, a.base - 0.105], [x, a.base - 0.119], [x + 0.014, a.base - 0.105], [x, a.base - 0.091]]); s.push({ t: "path", lines: dots, closed: true, paint: "#17201f", sw: 0 }); }
  }
  let y = floorZ;
  for (const l of SLAB_LAYERS) { s.push(...material({ x: a.from, y, w: a.to - a.from, h: l.thick }, l.finish, l.finish === "hardcore" ? 0.8 : scale, true)); y += l.thick; }
  s.push({ t: "line", x1: a.from, y1: floorZ + 0.2, x2: a.to, y2: floorZ + 0.2, stroke: "accent", sw: 0.03 });
}

/** A cut from front to back. "at" is metres from the left side of the building. */
export function section(m: BuildingModel, u: Units = "metric", site: Site = emptySite(), at?: number): Drawing {
  const s: Shape[] = [], ix = indexModel(m), levels = [...m.levels].sort((a, b) => a.index - b.index), look = lookOf(m), D = levels[0].depth, top = levels.at(-1)!, H = top.elevation + top.height, rise = roofRise(m);
  const cut = Math.min(Math.max(at ?? defaultCut(m), 0.05), Math.max(...levels.map((l) => l.width)) - 0.05), f = designFoundation(m, site), frame = designFrame(m, site), slab = frame.slab, size = Math.min(0.62, Math.max(0.3, D / 32)), low = -levels[0].elevation, scale = Math.max(1, D / 14);
  const base = (low > 0 ? low + BUILD : GROUND_DROP) + f.depthToBase, bottom = base + 1.1, x0 = -3, x1 = D + 3, layers = earthLayers(site, bottom - GROUND_DROP), plate = levels.filter((l) => cut < l.width);
  // Footings within reach of the cut. The nearest row is shown when the cut falls between rows.
  let row = f.columns.filter((c) => Math.abs(c.x - cut) <= c.size / 2 + 0.3); if (!row.length) { const near = Math.min(...f.columns.map((c) => Math.abs(c.x - cut))); row = f.columns.filter((c) => Math.abs(c.x - cut) < near + 0.5); }
  const pads: { x: number; size: number; thick: number; column: number }[] = []; for (const c of row.sort((a, b) => a.y - b.y)) { const last = pads.at(-1); if (last && c.y - last.x < 0.6) continue; pads.push({ x: c.y, size: c.size, thick: f.types.find((t) => t.mark === c.mark)?.thick ?? 0.35, column: frame.columns.find((k) => k.id === c.id)?.size ?? 0.3 }); }
  s.push({ t: "rect", x: x0, y: -H - rise - 1, w: x1 - x0, h: H + rise + 1 + GROUND_DROP, fill: "none" });
  ground(s, { x0, x1, from: 0, to: D, base, bottom }, layers, pads, f, low, scale);
  if (low > 0) for (const y of [-OUTER / 2, D - OUTER / 2]) s.push(...material({ x: y, y: 0, w: OUTER, h: low + BUILD }, "rc", scale, true));

  // Ground beams join the footings, and carry the walls that the cut crosses.
  if (!f.raft) for (const b of f.beams) if (Math.abs(b.y1 - b.y2) < EPS && Math.min(b.x1, b.x2) <= cut && Math.max(b.x1, b.x2) >= cut) s.push(...material({ x: b.y1 - 0.15, y: low + BUILD - 0.2, w: 0.3, h: 0.5 }, "rc", scale, true));

  const wallAt = (z: number, h: number, x: number, t: number, id: string) => { if (h > 0.01) s.push(...material({ x: x - t / 2, y: -(z + h), w: t, h }, id, 1, true)); };
  for (const l of plate) {
    const z = l.elevation, last = l === top || !levels.some((n) => n.index === l.index + 1 && cut < n.width), clear = l.height - (last && m.roof !== "flat" ? 0.12 : slab), rooms = m.rooms.filter((r) => r.levelId === l.id && r.x < cut && r.x + r.w > cut).sort((a, b) => a.y - b.y);
    for (const r of rooms) {
      const wall = finishOf(roomLook(m, r).wall); s.push({ t: "rect", x: r.y, y: -(z + clear), w: r.d, h: clear, fill: "floor", ...(wall ? { paint: shade(wall.color, 1.45) } : {}) });
      if (r.role === "stair") flight(s, r, z, l.height, last, scale);
    }
    // Floor slab, with the finish of each room on top.
    if (l.index > levels[0].index) {
      s.push(...material({ x: rooms[0]?.y ?? 0, y: -z, w: (rooms.at(-1)?.y ?? 0) + (rooms.at(-1)?.d ?? D) - (rooms[0]?.y ?? 0), h: slab }, "rc", scale, true));
      for (const r of rooms) { const back = r.setback && !r.open ? (r.strip === "S" ? { x: r.y + r.d, w: r.setback } : { x: r.y - r.setback, w: r.setback }) : null; if (back) s.push(...material({ x: back.x, y: -z + 0.03, w: back.w, h: slab }, "rc", scale, true), { t: "line", x1: r.strip === "S" ? back.x + back.w - 0.06 : back.x + 0.06, y1: -z, x2: r.strip === "S" ? back.x + back.w - 0.06 : back.x + 0.06, y2: -z - 1.05, stroke: "ink", sw: 0.05 }); }
      const court = m.courtyard; if (court && cut > court.x && cut < court.x + court.w) s.push({ t: "rect", x: court.y, y: -z - 0.02, w: court.d, h: slab + 0.04, fill: "paper" });
    }
    if (m.courtyard && cut > m.courtyard.x && cut < m.courtyard.x + m.courtyard.w) s.push({ t: "rect", x: m.courtyard.y, y: -(z + l.height), w: m.courtyard.d, h: l.height, fill: "sky" });
    for (const r of rooms) { const floor = finishOf(roomLook(m, r).floor); if (floor) s.push({ t: "rect", x: r.y, y: -z - 0.03, w: r.d, h: 0.03, fill: "shared", paint: floor.color }); }
    // Walls that the cut goes through, with the doors and windows in them.
    const lines = new Map<number, Room[]>(); for (const r of rooms) for (const y of [r.y, r.y + r.d]) { const k = [...lines.keys()].find((v) => Math.abs(v - y) < 0.02) ?? y; lines.set(k, [...(lines.get(k) ?? []), r]); }
    for (const [y, own] of lines) {
      const outside = own.length < 2, t = outside ? OUTER : INNER, cutId = l.index < 0 && outside ? "rc" : "blockwork";
      const o = m.openings.find((q) => { if (q.levelId !== l.id) return false; const g = openingSegment(m, ix, q); return !!g && isHorizontal(g) && Math.abs(g.y1 - y) < 0.02 && g.x1 < cut && g.x2 > cut; });
      if (!o) wallAt(z, clear, y, t, cutId);
      else {
        const head = o.sill + o.height; wallAt(z, o.sill, y, t, cutId);
        s.push(...material({ x: y - t / 2, y: -(z + Math.min(clear, head + 0.2)), w: t, h: Math.min(0.2, clear - head) }, "rc", 1, true)); wallAt(z + head + 0.2, clear - head - 0.2, y, t, cutId);
        if (o.kind === "window") s.push({ t: "rect", x: y - 0.03, y: -(z + head), w: 0.06, h: o.height, fill: "glass", stroke: "ink", sw: 0.02 }, { t: "rect", x: y - t / 2 - 0.05, y: -(z + o.sill), w: t + 0.1, h: 0.05, fill: "frame", stroke: "ink", sw: 0.015 });
        else if (o.kind === "door") s.push({ t: "line", x1: y - 0.03, y1: -z, x2: y - 0.03, y2: -(z + head), stroke: "faint", sw: 0.02 }, { t: "line", x1: y + 0.03, y1: -z, x2: y + 0.03, y2: -(z + head), stroke: "faint", sw: 0.02 });
      }
      if (outside && look && l.index >= 0) s.push({ t: "rect", x: Math.abs(y) < D / 2 ? y - t / 2 - 0.03 : y + t / 2, y: -(z + clear), w: 0.03, h: o ? Math.max(0, clear - o.sill - o.height) : clear, fill: "wall", paint: look.outside.wall.color });
    }
    for (const r of rooms) if (r.role !== "stair") label(s, r.name.includes(": ") ? r.name.split(": ")[1] : r.name, null, r.y, -(z + clear * 0.72), r.d, Math.min(clear * 0.4, 0.9));
    if (last) roof(s, m, l.elevation + l.height, l === top ? rise : 0, rooms, slab, scale);
  }
  const lx = x1 + 0.5; let ly = -H; const gap = size * 1.45;
  for (const [i, l] of [...plate].reverse().entries()) { const y = -l.elevation; if (i && y - ly < gap) continue; ly = y; s.push({ t: "line", x1: D + 0.6, y1: y, x2: lx, y2: y, stroke: "muted", sw: 0.025, dash: true }, { t: "text", x: lx + 0.1, y: y - 0.06, text: `${levelText(l.elevation, u)} ${l.name}`, size, bold: true }); }
  const note = (text: string, i: number, bold = false) => s.push({ t: "text", x: lx + 0.1, y: Math.max(low, 0) + gap * (i + 1.6), text, size: size * 0.82, bold, tone: bold ? "ink" : "muted" });
  const lines: [string, boolean?][] = [["Ground floor, from the top (assumed)", true], ...SLAB_LAYERS.map((l): [string] => [l.name]), ["Foundation (concept sizing)", true], [f.raft ? "Raft likely. Thickness by engineer" : `Pads up to ${lengthText(Math.max(...pads.map((p) => p.size), 1), u)} square`], [`Base ${lengthText(f.depthToBase, u)} deep${f.depthAssumed ? " (assumed)" : ""}`], [`Bearing ${f.bearing} kPa${f.placeholder ? " (placeholder)" : ""}`], [`Floor slab ${lengthText(slab, u, 3)} (concept)`], ["Soil", true], ...layers.map((l): [string] => [short(l)])];
  lines.forEach(([t, b], i) => note(t, i, b));
  const y1 = Math.max(bottom, Math.max(low, 0) + gap * (lines.length + 1.6)), yTop = -H - rise - 1;
  return { title: "Section A-A", alt: `Section from back to front, ${lengthText(cut, u)} from the left side, showing ${plate.length} floors, the ground slab, ${pads.length} footings and ${layers.length} soil layers. Sizes are concept values for an engineer to design.`, x: x0 - 0.2, y: yTop, w: lx + size * 24 - x0, h: y1 - yTop + 0.3, shapes: s };
}

/** Concrete steps, cut along their length when the stair runs front to back. */
function flight(s: Shape[], r: Room, z: number, H: number, last: boolean, scale: number) {
  if (last) return;
  if (r.w > r.d) { const n = Math.round(H / 0.175); for (let i = 1; i < n; i++) s.push({ t: "line", x1: r.y + 0.15, y1: -(z + (i * H) / n), x2: r.y + Math.min(1.35, r.d - 0.15), y2: -(z + (i * H) / n), stroke: "muted", sw: 0.02 }); return; }
  const n = Math.max(3, Math.round(H / 0.175)), a0 = r.y + 1, run = r.d - 1.1, go = run / n, up = H / n, pts: [number, number][] = [[a0, -z]];
  for (let i = 0; i < n; i++) pts.push([a0 + i * go, -(z + (i + 1) * up)], [a0 + (i + 1) * go, -(z + (i + 1) * up)]);
  const paint = finishOf("rc")!.color; s.push({ t: "poly", pts: [...pts, [a0 + run, -(z + H - 0.28)], [a0 + 0.35, -z]], fill: "footing", paint, stroke: "ink", sw: 0.03 }, { t: "line", x1: a0, y1: -(z + 0.95), x2: a0 + run, y2: -(z + H + 0.95), stroke: "ink", sw: 0.04 }); void scale;
}

function roof(s: Shape[], m: BuildingModel, z: number, rise: number, rooms: Room[], slab: number, scale: number) {
  const look = lookOf(m), cover = look?.outside.roof.color ?? "#8b8a84", o = eavesOf(m), c = m.courtyard;
  if (m.roof === "flat" || !rise) {
    const runs: [number, number][] = []; for (const r of rooms) { const open = r.setback && !r.open, a = open && r.strip !== "S" ? r.y - r.setback : r.y, b = open && r.strip === "S" ? r.y + r.d + r.setback : r.y + r.d, p = runs.at(-1); if (p && a - p[1] < 0.05) p[1] = b; else runs.push([a, b]); }
    for (const [a, b] of runs) { s.push(...material({ x: a - OUTER / 2, y: -z, w: b - a + OUTER, h: slab }, "rc", scale, true), { t: "rect", x: a, y: -z - 0.1, w: b - a, h: 0.1, fill: "terrace", paint: "#e8d9a6", stroke: "ink", sw: 0.02 }, { t: "rect", x: a, y: -z - 0.14, w: b - a, h: 0.04, fill: "roof", paint: shade(cover, 0.7) }); for (const y of [a, b]) s.push(...material({ x: y - OUTER / 2, y: -z - 0.45, w: OUTER, h: 0.45 }, "blockwork", 1, true), { t: "rect", x: y - OUTER / 2 - 0.05, y: -z - 0.52, w: OUTER + 0.1, h: 0.07, fill: "frame", stroke: "ink", sw: 0.02 }); }
    return;
  }
  for (const [a, b] of c ? [[-o, c.y], [c.y + c.d, m.levels[0].depth + o]] : [[-o, m.levels[0].depth + o]]) {
    const mid = (a + b) / 2, t = 0.2; s.push({ t: "rect", x: a + o, y: -z, w: b - a - 2 * o, h: 0.12, fill: "paper", paint: "#e9e4d8", stroke: "ink", sw: 0.02 });
    s.push({ t: "poly", pts: [[a, -z], [mid, -z - rise], [b, -z], [b - t, -z], [mid, -z - rise + t], [a + t, -z]], fill: "timber", paint: "#c49a62", stroke: "ink", sw: 0.03 }, { t: "poly", pts: [[a - 0.05, -z - 0.02], [mid, -z - rise - 0.07], [b + 0.05, -z - 0.02], [b, -z + 0.03], [mid, -z - rise], [a, -z + 0.03]], fill: "roof", paint: cover, stroke: "ink", sw: 0.03 });
    // Trusses are a symbol. Roof members are for an engineer.
    s.push({ t: "line", x1: mid, y1: -z, x2: mid, y2: -z - rise + t, stroke: "trunk", sw: 0.07 }); for (const k of [-1, 1]) s.push({ t: "line", x1: mid, y1: -z, x2: mid + (k * (b - a)) / 4, y2: -z - rise / 2 + t * 0.7, stroke: "trunk", sw: 0.06 });
  }
}

/** A close-up of the edge of the slab and the footing under it, for the foundation sheet. */
export function slabDetail(m: BuildingModel, site: Site, x: number, y: number, size: number, u: Units): { shapes: Shape[]; w: number; h: number } {
  const f = designFoundation(m, site), s: Shape[] = [], pad = f.types.at(-1)!, k = 1.6, W = Math.max(4.6, pad.size + 3), base = GROUND_DROP + f.depthToBase, bottom = base + 0.7, layers = earthLayers(site, bottom - GROUND_DROP), wall = pad.size / 2 + 0.9;
  ground(s, { x0: 0, x1: W, from: wall, to: W, base, bottom }, layers, [{ x: wall, size: pad.size, thick: pad.thick, column: 0.3 }], f, 0, 0.7);
  s.push(...material({ x: wall - OUTER / 2, y: -0.9, w: OUTER, h: 0.9 + 0.2 }, "blockwork", 1, true), { t: "rect", x: W, y: -1, w: 0.02, h: bottom + 1, fill: "ink" });
  const tag = (text: string, ty: number, tx: number, py: number) => s.push({ t: "line", x1: tx, y1: py, x2: W + 0.25, y2: ty - size / k * 0.3, stroke: "ink", sw: 0.012 }, { t: "text", x: W + 0.3, y: ty, text, size: size / k });
  let py = 0, ty = -0.55; const step = (size / k) * 1.5; for (const l of SLAB_LAYERS) { tag(l.name, ty, W - 0.25, py + l.thick / 2); py += l.thick; ty += step; }
  tag(f.raft ? "Raft foundation likely, by engineer" : `Footing ${pad.mark}: ${lengthText(pad.size, u)} square, ${lengthText(pad.thick, u)} thick (concept)`, Math.max(ty, base - pad.thick), wall + pad.size / 2 - 0.1, base - pad.thick / 2); ty = Math.max(ty, base - pad.thick) + step;
  tag(`Base ${lengthText(f.depthToBase, u)} below ground${f.depthAssumed ? " (assumed)" : ""}, on 50 mm blinding`, ty, wall + pad.size / 2, base + 0.02); ty += step;
  for (const l of layers) { tag(short(l), ty, W - 0.15, GROUND_DROP + (l.from + l.to) / 2); ty += step; }
  const move = (q: Shape): Shape => { const X = (v: number) => x + v * k, Y = (v: number) => y + (v + 1.1) * k; switch (q.t) { case "rect": return { ...q, x: X(q.x), y: Y(q.y), w: q.w * k, h: q.h * k }; case "line": return { ...q, x1: X(q.x1), y1: Y(q.y1), x2: X(q.x2), y2: Y(q.y2), sw: q.sw * k }; case "poly": return { ...q, pts: q.pts.map(([a, b]) => [X(a), Y(b)]) }; case "path": return { ...q, lines: q.lines.map((l) => l.map(([a, b]) => [X(a), Y(b)])), sw: q.sw * k }; case "arc": return q; case "text": return { ...q, x: X(q.x), y: Y(q.y), size: q.size * k }; } };
  return { shapes: [...s.map(move), { t: "text", x, y: y + size * 0.3, text: "SLAB EDGE AND FOOTING, TYPICAL CUT (concept, not to scale with the plan)", size, bold: true }], w: W * k + size * 34, h: (Math.max(bottom, ty) + 1.1) * k };
}

