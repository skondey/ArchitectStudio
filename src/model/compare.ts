// Lists what changed between two saved designs, using permanent object ids.
import { area, indexModel, openingSegment, segmentLength } from "./geometry";
import { STYLES } from "./catalog";
import type { BuildingModel } from "./schema";
export function compareModels(a: BuildingModel, b: BuildingModel): string[] {
  const out: string[] = [], A = indexModel(a), B = indexModel(b);
  const floors = (m: BuildingModel) => m.levels.filter((l) => l.index >= 0).length;
  if (floors(a) !== floors(b)) out.push(`Floors above ground: ${floors(a)} → ${floors(b)}`);
  if (a.roof !== b.roof) out.push(`Roof: ${a.roof} → ${b.roof}`);
  if (a.style !== b.style) out.push(`Style: ${a.style ? STYLES[a.style].name : "none"} → ${b.style ? STYLES[b.style].name : "none"}`);
  if (JSON.stringify(a.outsideFinish) !== JSON.stringify(b.outsideFinish)) out.push("Outside finishes changed");
  if (JSON.stringify(a.furniture) !== JSON.stringify(b.furniture)) out.push(`Furniture changed: ${a.furniture.length} → ${b.furniture.length} chosen pieces`);
  if (a.layout !== b.layout) out.push(`Layout: ${a.layout} → ${b.layout}`);
  for (const l of b.levels) { const o = A.levels.get(l.id); if (o && Math.abs(o.height - l.height) > 0.004) out.push(`${l.name} height: ${o.height.toFixed(2)} → ${l.height.toFixed(2)} m`); }
  for (const r of b.rooms) {
    const o = A.rooms.get(r.id), where = B.levels.get(r.levelId)!.name;
    if (!o) { out.push(`Added ${r.name}, ${area(r).toFixed(1)} m², ${where}`); continue; }
    if (o.name !== r.name) out.push(`Renamed ${o.name} → ${r.name}, ${where}`);
    if (Math.abs(area(o) - area(r)) > 0.05) out.push(`${r.name}, ${where}: ${area(o).toFixed(1)} → ${area(r).toFixed(1)} m²`);
    else if (Math.abs(o.x - r.x) + Math.abs(o.y - r.y) > 0.05) out.push(`Moved ${r.name}, ${where}`);
  }
  for (const r of a.rooms) if (!B.rooms.has(r.id)) out.push(`Removed ${r.name}, ${A.levels.get(r.levelId)!.name}`);
  const old = new Map(a.openings.map((o) => [o.id, o])), now = new Set(b.openings.map((o) => o.id));
  const width = (m: BuildingModel, ix: typeof A, o: BuildingModel["openings"][number]) => { const g = openingSegment(m, ix, o); return g ? segmentLength(g) : o.width; };
  for (const o of b.openings) { const p = old.get(o.id); if (!p) continue; const w0 = width(a, A, p), w1 = width(b, B, o); if (Math.abs(w0 - w1) > 0.01) out.push(`${o.kind === "window" ? "Window" : "Door"} in ${B.rooms.get(o.roomId)?.name}: ${w0.toFixed(2)} → ${w1.toFixed(2)} m wide`); }
  const added = b.openings.filter((o) => !old.has(o.id)).length, gone = a.openings.filter((o) => !now.has(o.id)).length;
  if (added) out.push(`Added ${added} doors or windows`); if (gone) out.push(`Removed ${gone} doors or windows`);
  return out;
}
