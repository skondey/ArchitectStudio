// The ground under the building, for sections and the cut-away 3D view. Layers
// come from the ground report when there is one. Otherwise they are a picture
// of the soil type the user picked, and every label says "assumed".
import type { Site } from "@/model/schema";

export interface EarthLayer { from: number; to: number; finish: string; name: string; assumed: boolean }
const KINDS: [RegExp, string][] = [[/topsoil|top soil|organic|peat|humus/i, "topsoil"], [/fill|made ground/i, "fillsoil"], [/laterit|murram|hardpan/i, "lateritesoil"], [/rock|granite|shale|sandstone|limestone|mudstone|schist|gneiss|bedrock/i, "rocksoil"]];
const MIXED: [RegExp, string][] = [[/gravel|cobble|boulder/i, "gravelsoil"], [/sand/i, "sandsoil"], [/silt|loam|marl/i, "siltsoil"], [/clay/i, "claysoil"]];
/** Reports write the main soil in capitals or last: "stiff sandy CLAY" is clay. */
export function soilFinish(description: string): string {
  const fixed = KINDS.find(([re]) => re.test(description)); if (fixed) return fixed[1];
  const capitals = description.match(/\b[A-Z]{4,}\b/g)?.join(" ") ?? "", main = MIXED.find(([re]) => re.test(capitals)); if (main) return main[1];
  let best = "subsoil", at = -1; for (const [re, id] of MIXED) { const i = description.toLowerCase().search(re); if (i > at) { at = i; best = id; } } return best;
}
const TYPE: Record<Site["ground"], [string, string]> = { unknown: ["subsoil", "Subsoil, type not known"], clay: ["claysoil", "Clay"], sand: ["sandsoil", "Sand"], rock: ["rocksoil", "Rock"], fill: ["fillsoil", "Made ground"], sloping: ["subsoil", "Subsoil, type not known"] };
/** Layers from ground level down to at least "depth" metres. */
export function earthLayers(site: Site, depth: number): EarthLayer[] {
  const log = [...site.soil.layers].filter((l) => l.to > l.from).sort((a, b) => a.from - b.from), out: EarthLayer[] = []; let at = 0;
  for (const l of log) { if (l.to <= at + 0.01) continue; if (l.from > at + 0.05) out.push({ from: at, to: l.from, finish: "subsoil", name: "Not in the log", assumed: true }); out.push({ from: Math.max(at, l.from), to: l.to, finish: soilFinish(l.description), name: l.description, assumed: false }); at = l.to; }
  if (!log.length) { out.push({ from: 0, to: 0.3, finish: "topsoil", name: "Topsoil", assumed: true }); at = 0.3; const [finish, name] = TYPE[site.ground]; if (at < depth) out.push({ from: at, to: depth, finish, name, assumed: true }); return out; }
  if (at < depth) { const last = out.at(-1)!; out.push({ from: at, to: depth, finish: last.finish, name: "Below the log", assumed: true }); }
  return out.filter((l) => l.from < depth).map((l) => ({ ...l, to: Math.min(l.to, depth) }));
}
/** Layers of a ground floor slab from the top down. Usual concept thicknesses, not designed ones. */
export const SLAB_LAYERS = [
  { finish: "marble", thick: 0.05, name: "Floor finish and screed, 50 mm" }, { finish: "rc", thick: 0.15, name: "Concrete slab, 150 mm" }, { finish: "sandsoil", thick: 0.05, name: "Damp-proof sheet on sand, 50 mm" }, { finish: "hardcore", thick: 0.2, name: "Compacted hardcore, 200 mm" },
] as const;
/** How far the ground outside sits below the floor. */
export const GROUND_DROP = 0.15;
