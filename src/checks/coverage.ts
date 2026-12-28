// What the app does and does not do, by discipline. Shown in the app and docs.
export const COVERAGE: [string, string, "Implemented and tested" | "Concept only" | "Requires professional completion" | "Unsupported"][] = [
  ["Room layout, sizes and schedules", "Plans, sizes and lists come from one model", "Implemented and tested"],
  ["Elevations, section, roof and 3D view", "Drawn from the same model, without construction detail", "Concept only"],
  ["Site sketch", "Uses your plot size. It is not a survey", "Concept only"],
  ["Three ADA size rules (US public buildings)", "Doors, corridors and turning space on drawn sizes", "Implemented and tested"],
  ["Ghana Building Code and US local codes", "Named with sources, not checked", "Requires professional completion"],
  ["Planning, permits and setbacks", "Confirm with the local authority", "Requires professional completion"],
  ["Foundations and ground", "Options explained only. No sizes", "Requires professional completion"],
  ["Structural frame and reinforcement", "Not designed", "Requires professional completion"],
  ["Fire safety and escape", "Stairs are space allowances", "Requires professional completion"],
  ["Water, drainage, power and cooling", "Not drawn", "Requires professional completion"],
  ["Cost estimate", "Not offered", "Unsupported"],
  ["Curved or sloping walls, DWG and IFC files", "Not offered", "Unsupported"],
];
export const FOUNDATIONS: [string, string, string][] = [
  ["Strip foundations", "A continuous base under walls", "Often considered for low buildings on firm, even ground"],
  ["Pad foundations", "Separate bases under columns", "Often considered for framed buildings on firm ground"],
  ["Raft foundation", "One slab under the whole building", "Often considered where ground is weak or may settle unevenly"],
  ["Piles", "Columns taken down to stronger ground", "Often considered for heavy or tall buildings, or poor upper ground"],
];
