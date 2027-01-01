// Live numbers and one-click suggestions. Everything is worked out from the
// design itself with simple rules that are written next to each suggestion.
// They are common design guidance, not a building code. Every fix is tried on
// a copy first, so a button is only shown when it will work.
import { applyEdit, canResize, EditError, roomLength, type Edit } from "./edit";
import { area, FACES, indexModel, openingSegment, outsideWall, segmentLength } from "./geometry";
import type { BuildingModel, Site } from "./schema";

export interface Metrics { gross: number; net: number; useful: number; footprint: number; floors: number; glazing: number; coverage: number | null; far: number | null; rooms: number }
export interface Tip { id: string; title: string; why: string; edits: Edit[]; roomId?: string }
const LIGHT = ["living", "sleeping", "teaching", "care", "work", "kitchen"];

export function metrics(m: BuildingModel, site: Site): Metrics {
  const ix = indexModel(m), up = m.levels.filter((l) => l.index >= 0), court = m.courtyard ? area(m.courtyard) : 0, gross = m.levels.reduce((n, l) => n + ix.byLevel.get(l.id)!.reduce((k, r) => k + area(r), 0), 0);
  const net = m.rooms.filter((r) => r.role === "room").reduce((n, r) => n + area(r), 0), ground = m.levels.find((l) => l.index === 0)!, footprint = ground.width * ground.depth - court, plot = site.plotWidth && site.plotDepth ? site.plotWidth * site.plotDepth : null;
  const wall = up.reduce((n, l) => n + 2 * (l.width + l.depth) * l.height, 0), glass = m.openings.filter((o) => o.kind === "window" && o.other !== "court").reduce((n, o) => n + o.width * o.height, 0);
  return { gross, net, useful: gross ? net / gross : 0, footprint, floors: up.length, glazing: wall ? glass / wall : 0, coverage: plot ? footprint / plot : null, far: plot ? up.reduce((n, l) => n + ix.byLevel.get(l.id)!.reduce((k, r) => k + area(r), 0), 0) / plot : null, rooms: m.rooms.filter((r) => r.role === "room").length };
}
const works = (m: BuildingModel, edits: Edit[]) => { try { let t = m; for (const e of edits) t = applyEdit(t, e).model; return true; } catch (e) { if (e instanceof EditError) return false; throw e; } };

export function suggestions(m: BuildingModel, limit = 8): Tip[] {
  const ix = indexModel(m), out: Tip[] = [], add = (t: Tip) => { if (out.length < limit && works(m, t.edits)) out.push(t); }, up = (id: string) => ix.levels.get(id)!.index >= 0;
  const wallsOf = (id: string) => { const r = ix.rooms.get(id)!, l = ix.levels.get(r.levelId)!; return FACES.flatMap((f) => { const w = outsideWall(r, l, f); return w && segmentLength(w) > 1.2 ? [{ f, len: segmentLength(w) }] : []; }).sort((a, b) => b.len - a.len); };
  const windows = (id: string) => m.openings.filter((o) => o.roomId === id && o.kind === "window");
  if (!m.style) add({ id: "style", title: "Give the building a style", why: "This design has no style yet, so the elevations are plain. You can try all five on the style board.", edits: [{ type: "setStyle", style: m.roof === "flat" ? "contemporary" : "tropical" }] });
  const main = m.rooms.filter((r) => LIGHT.includes(r.category) && r.role === "room" && up(r.levelId));
  for (const r of main) if (!windows(r.id).length) { const w = wallsOf(r.id)[0]; if (w) add({ id: `light-${r.id}`, roomId: r.id, title: `Add a window to ${r.name}`, why: "This main room has an outside wall but no window.", edits: [{ type: "addOpening", roomId: r.id, other: `out:${w.f}`, kind: "window", width: Math.min(1.8, Math.round((w.len - 0.4) * 10) / 10) }] }); }
  for (const r of m.rooms) if (r.target && canResize(r, m) && area(r) < r.target * 0.9) { const length = Math.round((roomLength(r) * r.target / area(r)) * 20) / 20; for (const k of [1, 0.5]) { const e: Edit = { type: "resizeRoom", roomId: r.id, length: Math.round((roomLength(r) + (length - roomLength(r)) * k) * 100) / 100 }; if (works(m, [e])) { add({ id: `size-${r.id}`, roomId: r.id, title: `Make ${r.name} bigger`, why: `It is ${area(r).toFixed(1)} m² and you asked for ${r.target.toFixed(1)} m². Its neighbours give up the space.`, edits: [e] }); break; } } }
  // A tenth of the floor area is a widely used starting point for window size.
  for (const r of main) { const list = windows(r.id), glass = list.reduce((n, o) => n + o.width * o.height, 0), big = [...list].sort((a, b) => b.width - a.width)[0]; if (big && glass < area(r) * 0.1) { const seg = openingSegment(m, ix, big); if (seg) add({ id: `glass-${r.id}`, roomId: r.id, title: `Bigger window in ${r.name}`, why: `Its windows are ${Math.round((glass / area(r)) * 100)}% of the floor area. 10% or more is a common starting point.`, edits: [{ type: "setOpening", openingId: big.id, width: Math.round((big.width + (area(r) * 0.1 - glass) / big.height + 0.05) * 20) / 20, at: big.at }] }); } }
  // Air moves through a room much better with openings on two sides.
  for (const r of main) { const list = windows(r.id), sides = new Set(list.map((o) => o.other)); if (list.length && sides.size === 1) { const w = wallsOf(r.id).find((q) => !sides.has(`out:${q.f}`)); if (w) add({ id: `air-${r.id}`, roomId: r.id, title: `Cross breeze in ${r.name}`, why: "All its windows are on one side. A window on the other outside wall lets air pass through.", edits: [{ type: "addOpening", roomId: r.id, other: `out:${w.f}`, kind: "window", width: Math.min(1.2, Math.round((w.len - 0.4) * 10) / 10) }] }); } }
  const narrow = m.openings.filter((o) => o.kind === "door" && o.width < 0.8 && ix.rooms.get(o.roomId)?.category !== "wet"); if (narrow.length) { const edits = narrow.slice(0, 20).map((o): Edit => ({ type: "setOpening", openingId: o.id, width: 0.9 })); add({ id: "doors", title: `Widen ${narrow.length} narrow door${narrow.length > 1 ? "s" : ""}`, why: "They are under 0.80 m. A 0.90 m door is easier with furniture, a pram or a wheelchair.", edits }); }
  return out;
}
