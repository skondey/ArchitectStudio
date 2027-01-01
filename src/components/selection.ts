// What is picked in the studio. Every view uses the same short text for it:
// room:R4, item:R4.2, open:W-R4-S0, wall:R4:R5, face:S:R4 (the outside wall
// on that side, and the room behind it) or roof.
import type { BuildingModel } from "@/model/schema";

export const ITEM_MIME = "application/x-architect-item";
export type Selection = string | null;
/** The selection if the thing still exists, so a removed room does not stay picked. */
export function stillThere(m: BuildingModel, sel: Selection): Selection {
  if (!sel) return null; const [k, a, b] = sel.split(":"), room = (id: string) => m.rooms.some((r) => r.id === id);
  switch (k) { case "room": return room(a) ? sel : null; case "open": return m.openings.some((o) => o.id === a) ? sel : null; case "wall": return room(a) && room(b) ? sel : null; case "face": return !b || room(b) ? sel : `face:${a}`; case "item": return m.furniture.some((i) => i.id === a) || m.rooms.some((r) => r.furnished === "auto" && a.startsWith(`${r.id}.`)) ? sel : null; case "roof": return sel; default: return null; }
}
