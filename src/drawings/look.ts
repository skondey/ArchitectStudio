// What the building is made of: the chosen style with any finishes the user
// picked on top. Designs from before styles existed have no style and keep
// their old colours.
import { finishOf, STYLES, type Finish, type OutsidePart, type Style } from "@/model/catalog";
import type { BuildingModel, Room } from "@/model/schema";

export interface Look { style: Style; id: Record<OutsidePart, string>; outside: Record<OutsidePart, Finish> }
export function lookOf(m: BuildingModel): Look | null {
  if (!m.style) return null;
  const style = STYLES[m.style], id = { ...style.outside, ...m.outsideFinish } as Record<OutsidePart, string>, get = (p: OutsidePart) => finishOf(id[p]) ?? finishOf(style.outside[p])!;
  return { style, id, outside: { wall: get("wall"), accent: get("accent"), roof: get("roof"), frame: get("frame"), door: get("door") } };
}
/** The finish ids of a room's floor and walls. Null means the old plain look. */
export function roomLook(m: BuildingModel, r: Room): { floor: string | null; wall: string | null } {
  const s = m.style ? STYLES[m.style] : null, wet = r.category === "wet";
  return { floor: r.floor ?? (s ? (wet ? s.floor.wet : r.category === "sleeping" ? s.floor.sleep : r.role === "stair" || r.category === "service" || r.category === "parking" ? "concrete" : s.floor.main) : null), wall: r.wall ?? (s ? (wet ? s.inside.wet : s.inside.main) : null) };
}
export const eavesOf = (m: BuildingModel) => (m.style ? STYLES[m.style].eaves : 0.6);
export const pitchOf = (m: BuildingModel) => m.pitch ?? (m.style ? STYLES[m.style].pitch : 0.48);
/** Makes a colour darker (below 1) or lighter (above 1). */
export function shade(hex: string, k: number) { return `#${[1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16); return Math.round(Math.min(255, k <= 1 ? v * k : v + (255 - v) * (k - 1))).toString(16).padStart(2, "0"); }).join("")}`; }
