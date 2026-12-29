// The drawings a person can look at, with a plain name and a technical name.
export const VIEW_IDS = ["plan", "3d", "S", "N", "W", "E", "section", "roof", "site", "foundation", "soil", "plumbing", "electrical", "structure", "fire", "ventilation"] as const;
export type ViewId = (typeof VIEW_IDS)[number];
/** plain: what a first-time user sees. technical: what an architect or engineer calls it. extra: shown under "More drawings" in the simple mode. */
export const VIEW_NAMES: Record<ViewId, { plain: string; technical: string; extra: boolean }> = {
  plan: { plain: "Floor plan", technical: "Plan", extra: false }, "3d": { plain: "3D", technical: "3D", extra: false },
  S: { plain: "Front", technical: "South", extra: false }, N: { plain: "Back", technical: "North", extra: false }, W: { plain: "Left side", technical: "West", extra: false }, E: { plain: "Right side", technical: "East", extra: false },
  section: { plain: "Cut through the building", technical: "Section", extra: true }, roof: { plain: "Roof from above", technical: "Roof", extra: true }, site: { plain: "Building on the plot", technical: "Site", extra: true },
  foundation: { plain: "Foundations", technical: "Foundation", extra: true }, soil: { plain: "Ground and soil", technical: "Soil", extra: true }, plumbing: { plain: "Water and drains", technical: "Plumbing", extra: true },
  electrical: { plain: "Wiring and lights", technical: "Electrical", extra: true }, structure: { plain: "Frame and beams", technical: "Structure", extra: true }, fire: { plain: "Fire escape", technical: "Fire", extra: true }, ventilation: { plain: "Air and cooling", technical: "Ventilation", extra: true },
};
/** What someone typing "show me ..." most likely wants to see. The first match wins. */
export const VIEW_WORDS: [RegExp, ViewId][] = [
  [/plumb|pipe|water|drain|sewer|toilet fix/, "plumbing"], [/electric|wiring|wires|socket|light(s| point)|power|circuit|switch/, "electrical"], [/foundation|footing|pad|raft/, "foundation"], [/soil|ground|borehole|bearing/, "soil"],
  [/structur|column|beam|frame|slab/, "structure"], [/fire|escape|exit|evacuat/, "fire"], [/ventilat|air ?con|cooling|air flow|fan|\bac\b/, "ventilation"], [/section|cut through|slice/, "section"], [/roof/, "roof"], [/site|plot|boundary/, "site"],
  [/3 ?d|three d|model/, "3d"], [/front|south/, "S"], [/back|rear|north/, "N"], [/left|west/, "W"], [/right|east/, "E"], [/plan|layout|floor/, "plan"],
];
