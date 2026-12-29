// A concept structural frame: columns where the walls meet, beams along the
// carrying walls and a slab thickness, from simple rules of thumb. It shows a
// structural engineer where the app assumed the structure would go. It is not a
// structural design: loads, lateral stability, reinforcement and detailing are
// theirs to do.
import { round, type Segment } from "@/model/geometry";
import type { BuildingModel, Site } from "@/model/schema";
import { designFoundation } from "./foundation";

export const RULES = { concreteMPa: 25, ultimateFactor: 1.5, capacityOfConcrete: 0.4, beamSpanDepth: 12, slabSpanDepth: 28, beamWidth: 0.23, minColumn: 0.23, minSlab: 0.15 };
export interface FrameColumn { id: string; x: number; y: number; size: number; load: number }
export interface FrameBeam extends Segment { span: number; depth: number }
export interface Frame { columns: FrameColumn[]; beams: FrameBeam[]; slab: number; slabSpan: number; storeys: number; longestBeam: number; assumptions: string[]; notes: string[] }
const ceilTo = (v: number, step: number) => Math.ceil(v / step - 1e-9) * step;

export function designFrame(m: BuildingModel, site: Site): Frame {
  const f = designFoundation(m, site), storeys = m.levels.filter((l) => l.index >= 0).length;
  // Column area from the service load at the base: ultimate load divided by 0.4 of the concrete strength. Steel and slenderness are ignored.
  const columns = f.columns.map((c) => ({ id: c.id, x: c.x, y: c.y, load: Math.round(c.load), size: Math.max(RULES.minColumn, ceilTo(Math.sqrt((c.load * RULES.ultimateFactor) / (RULES.capacityOfConcrete * RULES.concreteMPa * 1000)), 0.05)) }));
  const beams = f.beams.map((b) => { const span = Math.hypot(b.x2 - b.x1, b.y2 - b.y1); return { ...b, span: round(span, 2), depth: Math.max(0.3, ceilTo(span / RULES.beamSpanDepth, 0.05)) }; });
  const rooms = m.rooms.filter((r) => m.levels.find((l) => l.id === r.levelId)!.index >= 0 && r.role === "room"), span = Math.max(2, ...rooms.map((r) => Math.min(r.w, r.d)));
  const slab = Math.max(RULES.minSlab, ceilTo(span / RULES.slabSpanDepth, 0.025)), longest = Math.max(0, ...beams.map((b) => b.span));
  const notes: string[] = [];
  if (storeys >= 4) notes.push(`${storeys} floors: wind and earthquake loads need a lateral system such as shear walls or a braced core. This sketch does not include one.`);
  if (longest > 6) notes.push(`The longest beam spans ${longest.toFixed(1)} m. Long spans may need deeper beams or extra columns.`);
  if (columns.some((c) => c.size > 0.5)) notes.push("Some column sizes are large. A different grid or higher strength concrete may suit better.");
  notes.push("Loads, load combinations, lateral stability, reinforcement, connections and the design code are for a structural engineer. Nothing here has been checked.");
  return {
    columns, beams, slab, slabSpan: span, storeys, longestBeam: longest, notes,
    assumptions: [
      `Reinforced concrete frame, concrete strength ${RULES.concreteMPa} MPa assumed.`,
      `Column size from the load at the base times ${RULES.ultimateFactor}, divided by ${RULES.capacityOfConcrete} of the concrete strength. Steel and slenderness ignored. The same size is drawn on every floor, and an engineer may reduce it higher up.`,
      `Beams ${RULES.beamWidth} m wide, as deep as the span divided by ${RULES.beamSpanDepth}, never less than 0.30 m.`,
      `Slab thickness is the widest room's short span (${span.toFixed(1)} m) divided by ${RULES.slabSpanDepth}, never less than ${RULES.minSlab} m.`,
      "Columns and beams follow the walls, so they sit inside walls and do not stand in rooms.",
    ],
  };
}
