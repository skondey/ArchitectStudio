// Reads ground investigation reports and checks the ground data for problems.
// Nothing here guesses: a value is only returned when the report text states
// it, and every value comes with the sentence it was read from.
import type { Site, SoilLayer } from "@/model/schema";

type Soil = Site["soil"];
export type Evidence = Soil["evidence"][number];
export interface SoilReading { bearing: number | null; foundingDepth: number | null; groundwaterDepth: number | null; layers: SoilLayer[]; evidence: Evidence[]; notes: string[] }

/** Used only when nobody has given a real number. It is deliberately low, so footings come out large. */
export const PLACEHOLDER_BEARING = 75;
/** Founding depth drawn when the report does not give one. A design assumption, not a ground fact. */
export const PLACEHOLDER_DEPTH = 1.2;

const WORDS = /clay|sand|silt|gravel|rock|fill|made ground|topsoil|top soil|peat|laterite|lateritic|granite|shale|loam|cobble|boulder|weathered|mudstone|sandstone|limestone|schist|gneiss|marl|organic|soil|murram|hardpan|gravelly|bedrock/i;
const toKpa = (v: number, unit: string) => { const u = unit.toLowerCase().replace(/\s/g, ""); return u === "psf" ? v * 0.04788 : u === "ksf" ? v * 47.88 : u.startsWith("t/m") ? v * 9.81 : u === "mpa" ? v * 1000 : u === "kg/cm2" || u === "kg/cm²" ? v * 98.1 : v; };
const toM = (v: number, unit: string) => (/^f/i.test(unit) ? v * 0.3048 : v);
const clip = (s: string, n = 220) => s.replace(/\s+/g, " ").trim().slice(0, n);

/** Reads the text of a report, one string per page. Returns only what the text says. */
export function readSoilText(pages: string[]): SoilReading {
  const out: SoilReading = { bearing: null, foundingDepth: null, groundwaterDepth: null, layers: [], evidence: [], notes: [] };
  const text = pages.map((p) => p.replace(/[ \t]+/g, " ")).map((p) => p.replace(/\u00a0/g, " "));
  const each = (re: RegExp, fn: (m: RegExpExecArray, page: number, src: string) => void) => text.forEach((p, i) => { for (const m of p.matchAll(new RegExp(re.source, re.flags.includes("g") ? re.flags : `${re.flags}g`))) fn(m as RegExpExecArray, i + 1, p); });
  const around = (src: string, m: RegExpExecArray) => clip(src.slice(Math.max(0, m.index - 40), m.index + m[0].length + 40));

  // Allowable bearing pressure. Several values are common, so the lowest is used and the rest are listed.
  const found: { v: number; page: number; quote: string }[] = [];
  each(/(allowable|safe|recommended|design|net\s+allowable)\s+(?:net\s+)?(?:soil\s+)?bearing\s+(?:capacity|pressure|resistance|stress|value)[^0-9\n]{0,70}?(\d{1,5}(?:[.,]\d+)?)\s*(kpa|kn\s*\/\s*m\s*(?:2|²|\^2)|psf|ksf|t\s*\/\s*m\s*(?:2|²)|mpa|kg\s*\/\s*cm\s*(?:2|²))/i, (m, page, src) => found.push({ v: Math.round(toKpa(Number(m[2].replace(",", ".")), m[3]) * 10) / 10, page, quote: around(src, m) }));
  if (found.length) { const low = found.reduce((a, b) => (b.v < a.v ? b : a)); out.bearing = low.v; out.evidence.push({ field: "Allowable bearing pressure", value: `${low.v} kPa`, page: low.page, quote: low.quote, verified: true }); if (found.length > 1) out.notes.push(`The report gives ${found.length} bearing values (${[...new Set(found.map((f) => `${f.v} kPa`))].join(", ")}). The lowest was used. Check which one applies to your footings.`); }

  const water = [] as { v: number; page: number; quote: string }[];
  each(/(ground\s*water|water\s*table|water\s+level|standing\s+water)[^0-9\n]{0,60}?(\d{1,2}(?:[.,]\d+)?)\s*(m\b|metres|meters|ft\b|feet)/i, (m, page, src) => water.push({ v: Math.round(toM(Number(m[2].replace(",", ".")), m[3]) * 100) / 100, page, quote: around(src, m) }));
  if (water.length) { const hi = water.reduce((a, b) => (b.v < a.v ? b : a)); out.groundwaterDepth = hi.v; out.evidence.push({ field: "Groundwater depth", value: `${hi.v} m`, page: hi.page, quote: hi.quote, verified: true }); }
  else if (text.some((p) => /(ground\s*water|water\s*table)[^.\n]{0,60}(not encountered|was not met|not found|not observed|dry)/i.test(p))) out.notes.push("The report says groundwater was not encountered. That only applies to the depth drilled.");

  each(/(found(?:ation|ed|ing)?|footings?)[^0-9\n]{0,40}?(?:depth|level|at|below|minimum)[^0-9\n]{0,30}?(\d(?:[.,]\d+)?)\s*(m\b|metres|meters|ft\b|feet)/i, (m, page, src) => { if (out.foundingDepth === null) { out.foundingDepth = Math.round(toM(Number(m[2].replace(",", ".")), m[3]) * 100) / 100; out.evidence.push({ field: "Founding depth", value: `${out.foundingDepth} m`, page, quote: around(src, m), verified: true }); } });

  // Borehole or test pit logs: "0.0 - 1.5 m  Brown silty CLAY". Only lines that name a ground type are used.
  const layerRe = /(\d{1,2}(?:[.,]\d{1,2})?)\s*m?\s*(?:-|–|—|to)\s*(\d{1,2}(?:[.,]\d{1,2})?)\s*m?\s*[:|,)\-–—]?\s*([A-Za-z][A-Za-z ,'/-]{3,90})/gi;
  text.forEach((p, i) => {
    const hits = [...p.matchAll(layerRe)].filter((m) => WORDS.test(m[3]) && Number(m[2].replace(",", ".")) > Number(m[1].replace(",", ".")));
    hits.forEach((m, k) => {
      const from = Number(m[1].replace(",", ".")), to = Number(m[2].replace(",", ".")), chunk = p.slice(m.index, hits[k + 1]?.index ?? m.index + 260), n = /\bN\s*(?:-?\s*value)?\s*[=:]\s*(\d{1,3})\b/i.exec(chunk) ?? /\bSPT\b[^0-9\n]{0,15}(\d{1,3})\b/i.exec(chunk);
      if (to <= 60 && !out.layers.some((l) => l.from === from && l.to === to)) { out.layers.push({ from, to, description: clip(m[3].replace(/\s+\d.*$/, ""), 120), spt: n ? Number(n[1]) : null }); if (out.layers.length <= 12) out.evidence.push({ field: `Layer ${from} to ${to} m`, value: clip(m[3].replace(/\s+\d.*$/, ""), 80), page: i + 1, quote: clip(chunk, 200), verified: true }); }
    });
  });
  out.layers.sort((a, b) => a.from - b.from);
  if (!out.bearing) out.notes.push("No allowable bearing pressure was found in the text. Type it in from the report.");
  return out;
}

/** What reading a ground report produced, and how it was read. */
export interface SoilFound extends SoilReading { checked: boolean; hadText: boolean; usedClaude: boolean; fileName: string }

/** Plain-language problems in the ground data. An empty list does not mean the data is right. */
export function soilWarnings(s: Soil): string[] {
  const w: string[] = [];
  if (s.bearingSource === "extracted") w.push("These numbers were read from a file by the app. Check each one against the report, then confirm them.");
  if (s.bearing !== null) {
    if (s.bearing < 40) w.push(`${s.bearing} kPa is very weak ground. A geotechnical engineer may advise soil improvement or piles.`);
    if (s.bearing > 600) w.push(`${s.bearing} kPa is unusually high for ordinary building ground. Check the unit in the report (kPa, kN/m², psf or ksf).`);
  }
  if (s.foundingDepth !== null && s.layers.length) {
    const at = s.layers.find((l) => s.foundingDepth! >= l.from && s.foundingDepth! < l.to);
    if (!at) w.push(`No layer is described at the founding depth of ${s.foundingDepth} m.`);
    else {
      if (/fill|made ground|topsoil|top soil|organic|peat|soft|loose/i.test(at.description)) w.push(`Footings at ${s.foundingDepth} m would sit in "${at.description}". Footings normally go below fill, topsoil and soft layers. An engineer must decide.`);
      if (at.spt !== null && at.spt < 5) w.push(`The layer at the founding depth has an SPT N value of ${at.spt}, which is low.`);
    }
  }
  if (s.groundwaterDepth !== null && s.foundingDepth !== null && s.groundwaterDepth < s.foundingDepth + 1) w.push(`Groundwater at ${s.groundwaterDepth} m is at or near the founding depth. Wet excavations and uplift need an engineer.`);
  const sorted = [...s.layers].sort((a, b) => a.from - b.from);
  sorted.forEach((l, i) => { const prev = sorted[i - 1]; if (prev && l.from < prev.to - 0.01) w.push(`Layers ${prev.from} to ${prev.to} m and ${l.from} to ${l.to} m overlap.`); if (prev && l.from > prev.to + 0.01) w.push(`There is no layer between ${prev.to} and ${l.from} m.`); });
  return w;
}

/** The ground data the foundation drawings will use, and how it is known. */
export function effectiveSoil(site: Site) {
  const s = site.soil, real = s.bearing !== null;
  return { bearing: real ? s.bearing! : PLACEHOLDER_BEARING, source: real ? s.bearingSource : ("assumed" as const), placeholder: !real, depth: s.foundingDepth ?? PLACEHOLDER_DEPTH, depthAssumed: s.foundingDepth === null, evidence: real && s.bearingSource === "tested" };
}

// Reading by Claude, checked against the text -----------------------------------------------------

/** What Claude returns for a ground report. Each value comes with the words it was taken from. */
export interface AiSoil {
  isGroundReport: boolean; summary: string; bearing: number | null; bearingQuote: string; bearingPage: number | null;
  foundingDepth: number | null; foundingQuote: string; groundwaterDepth: number | null; groundwaterQuote: string;
  layers: (SoilLayer & { quote: string })[]; warnings: string[];
}
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9.]+/g, " ").trim();
/** True when the quoted words really appear in the report text. */
export const quoteInText = (pages: string[], quote: string) => { const q = norm(quote); return q.length >= 8 && pages.some((p) => norm(p).includes(q)); };

/** Combines the plain text reading with Claude's. Claude's numbers count as checked only when their quote is found in the report text. */
export function mergeReadings(local: SoilReading, ai: AiSoil | null, pages: string[]): SoilReading & { checked: boolean } {
  const out: SoilReading & { checked: boolean } = { ...local, layers: [...local.layers], evidence: [...local.evidence], notes: [...local.notes], checked: true };
  if (!ai) return out;
  const hasText = pages.join("").trim().length > 200;
  const sure = (quote: string) => hasText && quoteInText(pages, quote);
  if (!ai.isGroundReport) { out.notes.push("This file does not look like a ground investigation report."); return out; }
  out.notes = out.notes.filter((n) => !(ai.bearing !== null && /No allowable bearing pressure/.test(n)));
  const take = (field: string, value: number | null, quote: string, page: number | null, unit: string, set: (v: number) => void, current: number | null, lowest = false) => {
    if (value === null || !(value > 0)) return;
    const ok = sure(quote);
    if (current !== null && (!lowest || value >= current)) { if (Math.abs(current - value) > 0.01) out.notes.push(`Claude read ${field.toLowerCase()} as ${value} ${unit}, which differs from the text reading of ${current} ${unit}. The text reading was kept.`); return; }
    set(value); out.evidence = out.evidence.filter((e) => e.field !== field); out.evidence.push({ field, value: `${value} ${unit}`, page, quote: quote.slice(0, 300), verified: ok });
    if (!ok) { out.checked = false; out.notes.push(`${field}: Claude gave ${value} ${unit}, but its quote was not found in the report text. Check it against the page.`); }
  };
  take("Allowable bearing pressure", ai.bearing, ai.bearingQuote, ai.bearingPage, "kPa", (v) => (out.bearing = v), out.bearing, true);
  take("Founding depth", ai.foundingDepth, ai.foundingQuote, null, "m", (v) => (out.foundingDepth = v), out.foundingDepth);
  take("Groundwater depth", ai.groundwaterDepth, ai.groundwaterQuote, null, "m", (v) => (out.groundwaterDepth = v), out.groundwaterDepth);
  if (!out.layers.length && ai.layers.length) {
    for (const l of ai.layers.slice(0, 30)) { out.layers.push({ from: l.from, to: l.to, description: l.description, spt: l.spt }); const ok = sure(l.quote); if (!ok) out.checked = false; if (out.evidence.length < 40) out.evidence.push({ field: `Layer ${l.from} to ${l.to} m`, value: l.description.slice(0, 80), page: null, quote: l.quote.slice(0, 300), verified: ok }); }
    out.layers.sort((a, b) => a.from - b.from);
  }
  for (const w of ai.warnings.slice(0, 5)) out.notes.push(`Claude noted: ${w.slice(0, 200)}`);
  if (!hasText) { out.checked = false; out.notes.push("The file has no readable text, so Claude read the pictures. Check every number against the pages."); }
  return out;
}