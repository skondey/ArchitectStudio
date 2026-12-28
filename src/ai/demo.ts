// Demo mode: reads common words and numbers without an AI service. It is
// deliberately simple and the app always labels its results as demo mode.
import { applyEdit, canResize, EditError, roomLength, type Edit } from "@/model/edit";
import { briefSchema, LIMITS, type Brief, type BuildingModel, type Space } from "@/model/schema";
import { makeSpace, templateBrief, TYPE_NAMES } from "@/model/templates";

const WORDS: Record<string, number> = { a: 1, an: 1, one: 1, single: 1, two: 2, double: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30 };
const NUM = `(\\d{1,3}|${Object.keys(WORDS).join("|")})`;
const toNum = (s: string) => WORDS[s.toLowerCase()] ?? Number(s);
const find = (text: string, re: string) => { const m = new RegExp(re, "i").exec(text); return m ? toNum(m[1]) : null; };

const TYPES: [Brief["buildingType"], RegExp][] = [
  ["mixed", /mixed[- ]use|shops? (below|under|on the ground).*(flat|apartment)|(flat|apartment)s?.*above.*shop/i], ["apartments", /apartment|\bflats?\b|condo/i], ["school", /school|kindergarten|nursery|college|classroom/i],
  ["clinic", /clinic|hospital|health cent|maternity|dental|surgery/i], ["hotel", /hotel|guest ?house|lodge|hostel/i], ["worship", /church|mosque|temple|chapel|worship/i], ["warehouse", /warehouse|factory|workshop|storage building/i],
  ["hall", /community (hall|cent)|event (hall|cent)|town hall|assembly hall/i], ["office", /(?<!home )\boffices?\b/i], ["shop", /\bshops?\b|store\b|supermarket|retail|restaurant|market/i], ["house", /house|home|villa|bungalow|duplex|residence|cottage/i],
];
const ROOMS: [RegExp, string, Space["category"], number][] = [
  [/study|home office/, "Study", "work", 11], [/pantry/, "Pantry", "storage", 5], [/gym/, "Gym", "flexible", 24], [/library/, "Library", "teaching", 50], [/prayer room/, "Prayer room", "flexible", 14], [/pharmacy/, "Pharmacy", "retail", 26],
  [/laborator|\blab\b/, "Laboratory", "care", 28], [/laundry/, "Laundry", "service", 7], [/cinema|media room/, "Media room", "flexible", 22], [/boys'? quarters|staff quarters/, "Staff quarters", "sleeping", 14], [/caf[eé]|canteen/, "Café", "assembly", 60], [/restaurant/, "Restaurant", "assembly", 110], [/maternity|ward/, "Ward", "care", 60], [/conference/, "Conference room", "work", 45], [/guest room/, "Guest bedroom", "sleeping", 14],
];

export interface BriefReply { brief: Brief; reply: string; questions: string[] }

export function demoBrief(message: string, current: Brief | null): BriefReply {
  const t = message.replace(/[–—]/g, "-");
  // The building named first wins, so "a house with a home office" is a house.
  const named = TYPES.map(([k, re]) => ({ k, at: t.search(re) })).filter((x) => x.at >= 0).sort((a, b) => Number(b.k === "mixed") - Number(a.k === "mixed") || a.at - b.at);
  const type = named[0]?.k ?? current?.buildingType ?? "house";
  let storeys = find(t, `${NUM}[- ]*(?:storey|story|stories|storeys|floors?|levels?)\\b`) ?? (/\bduplex\b/i.test(t) ? 2 : /bungalow|single[- ]storey/i.test(t) ? 1 : null);
  const tooHigh = storeys !== null && storeys > LIMITS.storeys;
  storeys = Math.min(LIMITS.storeys, storeys ?? current?.storeys ?? (type === "house" ? 1 : 2));
  const fresh = !current || current.buildingType !== type || current.storeys !== storeys;
  const b = structuredClone(fresh ? templateBrief(type, storeys) : current);
  if (current && fresh) { b.title = current.title; b.priorities = current.priorities; b.budget = current.budget; }
  let next = 100 + b.spaces.length;
  const add = (s: Parameters<typeof makeSpace>[1]) => b.spaces.push(makeSpace(next++, s));
  const drop = (re: RegExp) => { b.spaces = b.spaces.filter((s) => !re.test(s.name)); };
  const stepFree = /wheelchair|accessible|step[- ]free|disab|elderly/i.test(t);

  if (type === "house") {
    const beds = find(t, `${NUM}[- ]*(?:bed(?:room)?s?)\\b`);
    if (beds) {
      drop(/bedroom/i);
      const downstairs = stepFree && storeys > 1 ? 1 : 0;
      if (downstairs) { add(["Step-free bedroom", "sleeping", 1, 18, "ground", { stepFree: true }]); drop(/^toilet$/i); add(["Accessible bathroom", "wet", 1, 8, "ground", { stepFree: true }]); }
      if (beds - downstairs > 0) add(["Bedroom", "sleeping", Math.min(30, beds - downstairs), 15, storeys > 1 ? "upper" : "any"]);
    }
    const baths = find(t, `${NUM}[- ]*bath(?:room)?s?\\b`);
    if (baths) { drop(/^bathroom$/i); add(["Bathroom", "wet", Math.min(20, baths), 6, storeys > 1 ? "upper" : "any"]); }
  }
  const counted: [RegExp, string][] = [[/classroom/i, "Classroom"], [/consulting room/i, "Consulting room"], [/shop/i, "Shop"], [/flat|apartment/i, "Two-bedroom flat"], [/guest room|hotel room|room hotel/i, "Guest room"]];
  for (const [re, name] of counted) { const n = find(t, `${NUM}[- ]*(?:[a-z]+[- ]){0,2}(?:${re.source})s?\\b`); const s = b.spaces.find((x) => x.name === name); if (n && s && !(name === "Shop" && type === "shop")) s.count = Math.min(LIMITS.roomsPerSpace, n); }
  for (const [re, name, category, area] of ROOMS) if (new RegExp(re.source, "i").test(t) && !b.spaces.some((s) => new RegExp(re.source, "i").test(s.name))) add([name, category, 1, area, storeys > 1 && category === "assembly" ? "ground" : "any"]);
  const cars = find(t, `${NUM}[- ]*(?:cars?\\b|parking|car space)`) ?? find(t, `parking for ${NUM}`);
  if (cars || (/parking|garage|carport/i.test(t) && !b.spaces.some((s) => s.category === "parking"))) { drop(/parking/i); add(["Parking space", "parking", Math.min(200, cars ?? 1), 14]); }
  if (/basement/i.test(t)) { b.basements = Math.min(LIMITS.basements, find(t, `${NUM}[- ]*basement`) ?? 1); if (!b.spaces.some((s) => s.floor === "basement")) add([/parking/i.test(t) ? "Basement parking" : "Basement store", /parking/i.test(t) ? "parking" : "storage", 1, 120, "basement"]); }
  if (/pitched|gable/i.test(t)) b.roof = "gable"; else if (/hip(ped)? roof/i.test(t)) b.roof = "hip"; else if (/flat roof/i.test(t)) b.roof = "flat";
  const lib: [RegExp, string][] = [[/pool/i, "Swimming pool: not drawn yet"], [/solar/i, "Solar panels: noted, not sized"], [/lift|elevator/i, "Lift size and number need a specialist"], [/round|circular|curved|dome/i, "Curved shapes: the app draws straight-sided buildings only"]];
  b.unsupported = [...new Set([...b.unsupported, ...lib.filter(([re]) => re.test(t)).map(([, s]) => s), ...(tooHigh ? [`The app draws up to ${LIMITS.storeys} storeys above ground`] : [])])].slice(0, 20);
  b.priorities = [b.priorities, message.trim()].filter(Boolean).join("\n").slice(-600);
  if (!current || current.title === "New project") b.title = `My ${TYPE_NAMES[type].toLowerCase()}`;
  b.confirmed = false; b.assumptions = b.assumptions.map((a) => ({ ...a, confirmed: false }));
  const beds = b.spaces.filter((s) => s.category === "sleeping").reduce((n, s) => n + s.count, 0);
  const rooms = b.spaces.reduce((n, s) => n + s.count, 0);
  return {
    brief: briefSchema.parse(b),
    reply: `I read this as a ${TYPE_NAMES[type].toLowerCase()} with ${storeys} ${storeys > 1 ? "storeys" : "storey"}${beds && type === "house" ? ` and ${beds} bedrooms` : ""}, ${rooms} spaces in all. Please check the room list and the assumptions, and correct anything I missed.`,
    questions: b.budget ? [] : ["Do you have a budget in mind?"],
  };
}

export interface EditReply { edits: Edit[]; reply: string }
const CATS: [RegExp, Edit & { type: "addRoom" } extends infer T ? T extends { category: infer C } ? C : never : never, number][] = [[/bed/i, "sleeping", 14], [/bath|toilet|wc|shower/i, "wet", 6], [/kitchen/i, "kitchen", 14], [/store|storage|closet|pantry/i, "storage", 6], [/class/i, "teaching", 55], [/consult|treat|ward/i, "care", 16], [/shop/i, "retail", 40], [/office|study|meeting/i, "work", 14], [/living|lounge/i, "living", 22]];

export function demoEdits(message: string, m: BuildingModel, levelId: string): EditReply {
  const t = message.toLowerCase(), edits: Edit[] = [];
  const level = m.levels.find((l) => t.includes(l.name.toLowerCase())) ?? m.levels.find((l) => l.id === levelId)!;
  const named = m.rooms.filter((r) => t.includes(r.name.toLowerCase())).sort((a, b) => b.name.length - a.name.length || Number(b.levelId === level.id) - Number(a.levelId === level.id));
  const loose = named[0] ?? m.rooms.find((r) => r.levelId === level.id && canResize(r) && r.name.toLowerCase().split(/\W+/).some((w) => w.length > 3 && t.includes(w)));
  if (/add (another |a |one more )?(floor|storey|level)/.test(t)) edits.push({ type: "addFloor" });
  else if (/(remove|delete) (the )?(top|last|upper) (floor|storey)/.test(t)) edits.push({ type: "removeFloor" });
  else if (/roof/.test(t) && /flat|gable|pitched|hip/.test(t)) edits.push({ type: "setRoof", roof: /flat/.test(t) ? "flat" : /hip/.test(t) ? "hip" : "gable" });
  else if (/\badd\b/.test(t)) {
    const name = (/add (?:an? |another |one more )?([a-z' -]+?)(?: of | on | to | in |,|\.|\d|$)/.exec(t)?.[1] ?? "room").trim().slice(0, 40);
    const cat = CATS.find(([re]) => re.test(name)), size = /(\d+(?:\.\d+)?) ?(?:m2|m²|sq)/.exec(t);
    edits.push({ type: "addRoom", levelId: level.id, name: name[0].toUpperCase() + name.slice(1), category: cat?.[1] ?? "flexible", area: size ? Number(size[1]) : cat?.[2] ?? 12 });
  } else if (loose && /remove|delete/.test(t)) edits.push({ type: "removeRoom", roomId: loose.id });
  else if (loose && /rename|call/.test(t)) { const to = /(?:to|call (?:it|the \w+)) ["']?([\w' -]+)/.exec(message)?.[1]; if (to) edits.push({ type: "renameRoom", roomId: loose.id, name: to.trim().slice(0, 60) }); }
  else if (loose && /bigger|larger|wider|longer|increase|smaller|narrower|reduce|shrink/.test(t)) {
    const by = /(\d+(?:\.\d+)?) ?m\b/.exec(t), grow = /bigger|larger|wider|longer|increase/.test(t), step = by ? Number(by[1]) : roomLength(loose) * 0.15;
    // When the full step does not fit, offer the largest smaller step that does.
    for (const part of [1, 0.5, 0.2]) {
      const e: Edit = { type: "resizeRoom", roomId: loose.id, length: Math.round((roomLength(loose) + (grow ? step : -step) * part) * 100) / 100 };
      try { applyEdit(m, e); } catch (err) { if (err instanceof EditError && part > 0.2) continue; if (err instanceof EditError) return { edits: [], reply: err.message }; throw err; }
      return { edits: [e], reply: part === 1 ? "Here is a preview. Nothing changes until you apply it." : "There is only space for a smaller change here. For more, change the room size in the brief and choose a new layout." };
    }
  }
  if (!edits.length) return { edits: [], reply: "Demo mode did not understand that. Try “make the kitchen bigger”, “add a study”, “rename Bedroom 1 to Guest room” or “add another floor”." };
  try { applyEdit(m, edits[0]); } catch (e) { if (e instanceof EditError) return { edits: [], reply: e.message }; throw e; }
  return { edits, reply: "Here is a preview. Nothing changes until you apply it." };
}
