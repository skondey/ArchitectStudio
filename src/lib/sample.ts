// One fixed sample brief for the front page. The three designs are made by the same
// generator as a real project, so nothing on the landing page is a picture of a plan
// that the app cannot produce.
import { generateAlternatives, type Alternatives } from "@/model/alternatives";
import type { Brief } from "@/model/schema";
import { templateBrief } from "@/model/templates";

export function sampleBrief(): Brief {
  const b = templateBrief("house", 1, "GB");
  return { ...b, title: "Sample family house", confirmed: true, spaces: b.spaces.map((s) => (s.name === "Bathroom" ? { ...s, count: 2 } : s)) };
}

let cached: Alternatives | undefined;
/** Generated once per server process, because it takes about a second. */
export function sampleDesigns(): Alternatives { return (cached ??= generateAlternatives(sampleBrief())); }

/** The room list of the sample brief in plain words, for the caption. */
export function sampleProgram(b: Brief = sampleBrief()): string {
  const n = (name: string) => b.spaces.filter((s) => s.name === name).reduce((t, s) => t + s.count, 0), bedrooms = n("Master bedroom") + n("Bedroom");
  return `${bedrooms} bedrooms, ${n("Bathroom")} bathrooms, a living room, a kitchen with dining, a toilet and a utility room`;
}
