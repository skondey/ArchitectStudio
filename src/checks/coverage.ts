// What the app does and does not do, by discipline. Shown in the app and docs.
export const COVERAGE: [string, string, "Implemented and tested" | "Concept only" | "Requires professional completion" | "Unsupported"][] = [
  ["Room layout, sizes and schedules", "Plans, sizes and lists come from one model", "Implemented and tested"],
  ["Elevations, section, roof and 3D view", "Drawn from the same model, without construction detail", "Concept only"],
  ["Site sketch", "Uses your plot size. It is not a survey", "Concept only"],
  ["Three ADA size rules (US public buildings)", "Doors, corridors and turning space on drawn sizes", "Implemented and tested"],
  ["Ghana Building Code and US local codes", "Named with sources, not checked", "Requires professional completion"],
  ["Planning, permits and setbacks", "Confirm with the local authority", "Requires professional completion"],
  ["Foundation plan and soil profile", "Concept pad layout sized from the bearing pressure you give, or a marked low placeholder. Ground reports can be read and checked by you", "Concept only"],
  ["Foundation design and ground investigation", "Settlement, piles, rafts, reinforcement and the soil test itself", "Requires professional completion"],
  ["Structural frame sketch", "Columns, beams and slab thickness from rules of thumb, with the assumptions listed", "Concept only"],
  ["Structural design, reinforcement and lateral stability", "Not designed", "Requires professional completion"],
  ["Fire escape sketch", "Walking distances, fire doors, call points and extinguishers, with planning flags", "Concept only"],
  ["Fire safety design and code compliance", "Ratings, sprinklers, alarms and smoke control are not designed", "Requires professional completion"],
  ["Ventilation and cooling sketch", "Window opening, extract fans and cooling units", "Concept only"],
  ["Plumbing and electrical layouts", "Concept fixtures, stacks, points, boards and routes for each floor", "Concept only"],
  ["Pipe and cable sizes, circuits, supply, duct and cooling design", "Not designed", "Requires professional completion"],
  ["Cost estimate", "Not offered", "Unsupported"],
  ["Curved or sloping walls, DWG and IFC files", "Not offered", "Unsupported"],
];
export const FOUNDATIONS: [string, string, string][] = [
  ["Strip foundations", "A continuous base under walls", "Often considered for low buildings on firm, even ground"],
  ["Pad foundations", "Separate bases under columns", "Often considered for framed buildings on firm ground"],
  ["Raft foundation", "One slab under the whole building", "Often considered where ground is weak or may settle unevenly"],
  ["Piles", "Columns taken down to stronger ground", "Often considered for heavy or tall buildings, or poor upper ground"],
];
