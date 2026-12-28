// The list of codes and standards the app knows about, with honest limits.
// "public" text can be checked. "licensed" text must be read by a professional
// with their own copy, so the app names it but never reports a result for it.
export const RULESET_VERSION = "2026.12.27-1";
export interface CodeSource { id: string; country: "GH" | "US"; title: string; edition: string; authority: string; url: string; retrieved: string; access: "public" | "licensed"; covers: string; note: string }

export const SOURCES: CodeSource[] = [
  { id: "GH-GS1207", country: "GH", title: "Ghana Building Code, GS 1207", edition: "2018", authority: "Ghana Standards Authority", url: "https://www.gsa.gov.gh/2018/11/ghana-building-code-unveiled/", retrieved: "2026-12-27", access: "licensed", covers: "Planning, structure, fire, access, services and permits", note: "No automatic checks. A professional must use a licensed copy and confirm current amendments." },
  { id: "GH-MMDA", country: "GH", title: "Local assembly planning and permit requirements", edition: "Set by each assembly", authority: "Metropolitan, Municipal or District Assembly", url: "https://www.gsa.gov.gh/2018/11/ghana-building-code-unveiled/", retrieved: "2026-12-27", access: "licensed", covers: "Zoning, setbacks, permits and habitation certificates", note: "Ask the assembly for the plot. The app does not hold these rules." },
  { id: "US-ADA-2010", country: "US", title: "2010 ADA Standards for Accessible Design", edition: "2010", authority: "US Department of Justice and US Access Board", url: "https://www.access-board.gov/ada/", retrieved: "2026-12-27", access: "public", covers: "Access to public and commercial buildings", note: "Three size rules are checked. They do not cover the full standard. Private homes are generally outside it." },
  { id: "US-ICODES", country: "US", title: "International Building Code and International Residential Code", edition: "Depends on state and city", authority: "Adopted by each state or local authority", url: "https://www.iccsafe.org/adoptions-map/", retrieved: "2026-12-27", access: "licensed", covers: "Structure, fire, escape, energy and services", note: "The adopted edition and amendments differ by place. No automatic checks." },
];
export const COUNTRY_NAMES = { "": "Not given", GH: "Ghana", US: "United States", other: "Another country" } as const;
