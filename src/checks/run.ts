// Runs the automatic checks. A result is only "pass" when the app measured it.
// Anything that needs evidence, a licensed code or an engineer says so instead.
import { countryName } from "@/model/regions";
import { area, indexModel, openingSegment, segmentLength } from "@/model/geometry";
import { geometryProblems, unreachableRooms } from "@/model/edit";
import { buildingExtent } from "@/drawings/drawings";
import type { Brief, BuildingModel, Site } from "@/model/schema";
import { RULESET_VERSION, SOURCES } from "./registry";

export type Status = "pass" | "fail" | "needs_input" | "not_checked" | "not_applicable";
export const STATUS_TEXT: Record<Status, string> = { pass: "Pass", fail: "Fail", needs_input: "Needs input", not_checked: "Not checked", not_applicable: "Not applicable" };
export interface Check { id: string; group: "Design" | "Ground and structure" | "Rules and safety" | "Services"; title: string; status: Status; found: string; source: string; limits: string; objects: string[] }
export interface CheckReport { ruleset: string; checks: Check[] }

const DESIGN = "Measured from the building model";
const INCH = 0.0254;

export function runChecks(m: BuildingModel, brief: Brief, site: Site): CheckReport {
  const ix = indexModel(m), out: Check[] = [];
  const add = (group: Check["group"], id: string, title: string, status: Status, found: string, source: string, limits = "", objects: string[] = []) => out.push({ id, group, title, status, found, source, limits, objects: objects.slice(0, 50) });
  const names = (ids: string[]) => ids.slice(0, 3).map((i) => ix.rooms.get(i)?.name ?? i).join(", ") + (ids.length > 3 ? ` and ${ids.length - 3} more` : "");

  const bad = geometryProblems(m);
  add("Design", "geometry", "Rooms fit together without gaps", bad.length ? "fail" : "pass", bad[0] ?? `${m.rooms.length} spaces on ${m.levels.length} ${m.levels.length > 1 ? "floors" : "floor"}`, DESIGN);
  const lost = unreachableRooms(m);
  add("Design", "reach", "Every room can be reached from the entrance", lost.length ? "fail" : "pass", lost.length ? `Cannot reach ${names(lost.map((r) => r.id))}` : "Doors, corridors and stairs connect all rooms", DESIGN, "Does not check escape distances.", lost.map((r) => r.id));
  const small = m.rooms.filter((r) => r.target && area(r) < r.target * 0.9);
  add("Design", "areas", "Rooms are at least 90% of the size asked for", small.length ? "fail" : "pass", small.length ? `Too small: ${names(small.map((r) => r.id))}` : "All rooms match the brief", "Your brief", "", small.map((r) => r.id));
  const missing = brief.spaces.filter((s) => s.category !== "outdoor" && s.category !== "parking" && !m.rooms.some((r) => r.spaceId === s.id));
  add("Design", "program", "Every room type in the brief is in the design", missing.length ? "fail" : "pass", missing.length ? `Missing: ${missing.map((s) => s.name).slice(0, 4).join(", ")}` : `${brief.spaces.length} room types`, "Your brief");
  const needLight = ["living", "sleeping", "teaching", "care", "work", "kitchen"];
  const dark = m.rooms.filter((r) => needLight.includes(r.category) && ix.levels.get(r.levelId)!.index >= 0 && !m.openings.some((o) => o.kind === "window" && o.roomId === r.id));
  add("Design", "windows", "Main rooms have a window", dark.length ? "fail" : "pass", dark.length ? `No window: ${names(dark.map((r) => r.id))}` : "All main rooms above ground have a window", DESIGN, "Does not check light levels or fresh air rates.", dark.map((r) => r.id));
  const e = buildingExtent(m);
  if (!site.plotWidth || !site.plotDepth) add("Design", "plot", "The building fits on the plot", "needs_input", "Plot size not given", "Site information");
  else { const fits = e.w <= site.plotWidth && e.d <= site.plotDepth; add("Design", "plot", "The building fits on the plot", fits ? "pass" : "fail", `Building with parking and terraces: ${e.w.toFixed(1)} by ${e.d.toFixed(1)} m. Plot: ${site.plotWidth} by ${site.plotDepth} m`, `Plot size, ${site.plotSource === "surveyed" ? "surveyed" : "not surveyed"}`, "Does not check legal setbacks."); }

  const tested = (site.facts.groundInvestigation?.source === "tested" && !!site.facts.groundInvestigation.value) || (site.soil.bearingSource === "tested" && site.soil.bearing !== null);
  const typed = site.soil.bearing !== null && !tested;
  add("Ground and structure", "foundation", "Foundation design", tested ? "not_checked" : "needs_input", tested ? "A ground report is recorded. The foundation plan is a concept layout. An engineer must design the foundations." : typed ? "A bearing pressure was entered but is not confirmed from a ground report" : "No ground investigation report. The foundation plan uses a low placeholder pressure", "Site information", "Naming a soil type is not evidence of strength.");
  add("Ground and structure", "frame", "Columns, beams, slabs and walls", "not_checked", "The app does not design structure", "Structural engineer needed", m.levels.length > 3 ? "Several floors: get a structural engineer involved early." : "");
  add("Ground and structure", "loads", "Wind, earthquake and other loads", site.country && site.locality ? "not_checked" : "needs_input", site.country && site.locality ? "Loads for this place must come from an engineer" : "Location not given", "Structural engineer needed");

  const isPublic = !["house", "apartments"].includes(brief.buildingType);
  const ada = SOURCES.find((s) => s.id === "US-ADA-2010")!;
  if (site.country === "US") {
    const src = (n: string) => `${ada.title}, section ${n}`;
    const limits = "Checked on drawn sizes only. Handles, thresholds, slopes and furniture are not covered.";
    if (!isPublic) add("Rules and safety", "ada", "ADA size rules", "not_applicable", "Not run for homes. Shared areas of apartments and the Fair Housing Act need a professional.", ada.title);
    else {
      const doors = m.openings.filter((o) => o.kind !== "window"), narrow = doors.filter((o) => segmentLength(openingSegment(m, ix, o)!) < 32 * INCH);
      add("Rules and safety", "ada-404", "Doors at least 32 in (815 mm) clear", narrow.length ? "fail" : "pass", narrow.length ? `${narrow.length} narrow doors: ${names([...new Set(narrow.map((o) => o.roomId))])}` : `${doors.length} doors and passages measured`, src("404.2.3"), `${limits} The drawn width must be the clear opening.`, narrow.map((o) => o.id));
      const tight = m.rooms.filter((r) => r.role === "corridor" && Math.min(r.w, r.d) < 36 * INCH + 0.12);
      add("Rules and safety", "ada-403", "Corridors at least 36 in (915 mm) clear", tight.length ? "fail" : "pass", `Narrowest: ${Math.min(...m.rooms.filter((r) => r.role === "corridor").map((r) => Math.min(r.w, r.d))).toFixed(2)} m between wall centres`, src("403.5.1"), limits, tight.map((r) => r.id));
      const wc = m.rooms.filter((r) => r.category === "wet" && r.stepFree), noTurn = wc.filter((r) => Math.min(r.w, r.d) - 0.2 < 60 * INCH);
      add("Rules and safety", "ada-304", "Room for a 60 in (1525 mm) turning circle in step-free toilets", !wc.length ? "needs_input" : noTurn.length ? "fail" : "pass", !wc.length ? "No step-free toilet in the brief" : noTurn.length ? `Too narrow: ${names(noTurn.map((r) => r.id))}` : `${wc.length} rooms measured`, src("304.3.1"), `${limits} Fixtures can take up this space.`, noTurn.map((r) => r.id));
      add("Rules and safety", "ada-405", "Ramps no steeper than 1:12", "not_applicable", "No ramps are drawn. Entrance levels must be checked on site.", src("405.2"));
    }
    add("Rules and safety", "icodes", "State and local building code", "not_checked", site.region ? `${site.region}: confirm the adopted edition and amendments with the local authority` : "State not given. The code edition depends on it.", SOURCES.find((s) => s.id === "US-ICODES")!.title);
  } else if (site.country === "GH") {
    add("Rules and safety", "gs1207", "Ghana Building Code", "not_checked", "Needs a professional with a licensed copy", "GS 1207:2018, Ghana Standards Authority");
    add("Rules and safety", "mmda", "Local assembly permit and setbacks", "not_checked", site.locality ? `Ask the assembly for ${site.locality}` : "Town not given", "Metropolitan, Municipal or District Assembly");
  } else add("Rules and safety", "codes", "Local building code", site.country ? "not_checked" : "needs_input", site.country ? `The building code for ${countryName(site.country)} is not in the app yet. Ask the local building authority` : "Country not given", "Concept design only");
  add("Rules and safety", "fire", "Fire escape and fire separation", "not_checked", m.levels.length > 1 && (isPublic || m.rooms.some((r) => r.name === "Stair 2")) ? `${m.rooms.some((r) => r.name === "Stair 2") ? "Two stairs are" : "One stair is"} drawn as a starting point, not as a checked escape design` : "Needs a professional", "Fire engineer or architect needed", m.levels.filter((l) => l.index >= 0).length >= 7 ? "A building this tall needs specialist high-rise fire design." : "");
  const high = m.rooms.some((r) => r.role === "lift");
  add("Rules and safety", "lift", "Lift size and number", high ? "not_checked" : "not_applicable", high ? "The lift is a space allowance only" : "No lift in this design", "Lift specialist needed");
  for (const [id, title] of [["water", "Water supply and drainage"], ["power", "Electrical supply and layout"], ["air", "Ventilation, heating and cooling"]]) add("Services", id, title, "not_checked", "Concept pipe and cable routes are drawn for each floor. Sizes, circuits and clashes are not checked", "Services engineer needed");
  return { ruleset: RULESET_VERSION, checks: out };
}
