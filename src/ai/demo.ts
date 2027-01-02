// Demo mode: reads common words and numbers without an AI service. It is
// deliberately simple and the app always labels its results as demo mode.
import { CATALOG, ITEM_KINDS, STYLE_IDS, STYLES } from "@/model/catalog";
import { applyEdit, canResize, EditError, roomLength, type Edit } from "@/model/edit";
import { area, FACES, outsideWall } from "@/model/geometry";
import { VIEW_NAMES, VIEW_WORDS, type ViewId } from "@/drawings/views";
import { sizeFor, standardFor } from "@/model/standards";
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

export function demoBrief(message: string, current: Brief | null, country = ""): BriefReply {
  const t = message.replace(/[–—]/g, "-");
  // The building named first wins, so "a house with a home office" is a house.
  const named = TYPES.map(([k, re]) => ({ k, at: t.search(re) })).filter((x) => x.at >= 0).sort((a, b) => Number(b.k === "mixed") - Number(a.k === "mixed") || a.at - b.at);
  const type = named[0]?.k ?? current?.buildingType ?? "house";
  let storeys = find(t, `${NUM}[- ]*(?:storey|story|stories|storeys|floors?|levels?)\\b`) ?? (/\bduplex\b/i.test(t) ? 2 : /bungalow|single[- ]storey/i.test(t) ? 1 : null);
  const tooHigh = storeys !== null && storeys > LIMITS.storeys;
  storeys = Math.min(LIMITS.storeys, storeys ?? current?.storeys ?? (type === "house" ? 1 : 2));
  const fresh = !current || current.buildingType !== type || current.storeys !== storeys;
  const b = structuredClone(fresh ? templateBrief(type, storeys, country) : current);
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
  const stairs = /\b(?:one|single|1)\s+(?:staircase|stair|stairs|stairwell)\b/i.test(t) ? 1 : /\b(?:two|2|double)\s+(?:staircases?|stairs?|stairwells?)\b/i.test(t) ? 2 : null;
  if (stairs !== null) b.stairs = stairs;
  let flats: { total: number; perFloor: number | null } | null = null;
  if (type === "apartments" || type === "mixed") {
    const FLOOR = "(?:floor|storey|story|level)", UNIT = "(?:apartment|flat|unit)s?", EACH = `(?:\\s+(?:(?:on|in|to)\\s+)?(?:each|every)\\s+${FLOOR}|\\s+per\\s+${FLOOR})`;
    const per = find(t, `${NUM}[- ]*(?:[a-z]+[- ]){0,2}${UNIT}${EACH}`);
    const rest = t.replace(new RegExp(`${NUM}[- ]*(?:[a-z]+[- ]){0,2}${UNIT}${EACH}`, "i"), " ");
    const total = find(rest, `${NUM}[- ]*(?:[a-z]+[- ]){0,2}${UNIT}\\b`);
    const perFloor = per ?? (total && total % storeys === 0 && type === "apartments" ? total / storeys : null);
    if (per || total) flats = { total: perFloor ? perFloor * (type === "apartments" ? storeys : storeys - 1) : total!, perFloor };
    if (flats) {
      const beds = find(t, `${NUM}[- ]*bed(?:room)?s?\\b`) ?? 2, bedrooms = Math.min(5, beds);
      const kind = ["Studio flat", "One-bedroom flat", "Two-bedroom flat", "Three-bedroom flat", "Four-bedroom flat", "Five-bedroom flat"][bedrooms], size = [35, 50, 72, 95, 120, 145][bedrooms];
      drop(/flat/i);
      if (flats.perFloor && type === "apartments") add([kind, "dwelling", Math.min(LIMITS.roomsPerSpace, flats.perFloor), size, "every", { bedrooms }]);
      else add([kind, "dwelling", Math.min(LIMITS.roomsPerSpace, flats.total), size, storeys > 1 ? "upper" : "any", { bedrooms }]);
      const cars = b.spaces.find((s) => s.category === "parking"); if (cars && !find(t, `${NUM}[- ]*(?:cars?\\b|parking|car space)`)) cars.count = Math.min(200, Math.max(cars.count, flats.total));
    }
  }
  if (b.buildingType !== "house" && storeys > 1) b.assumptions = b.assumptions.map((a) => /^(Two|One) stairs? and at least one lift/.test(a.text) ? { ...a, text: b.stairs === 1 ? "One stair and at least one lift are drawn, as you asked. A fire and access specialist must confirm that one stair is enough for this height." : "Two stairs and at least one lift are drawn. A fire and access specialist must confirm the number and size." } : a);
  if (flats && b.buildingType === "apartments" && !b.assumptions.some((a) => /front door/.test(a.text))) b.assumptions.push({ id: `a${b.assumptions.length + 1}`, text: "Every flat has its own front door onto the shared corridor, reached from the shared lobby, the stair and the lift.", confirmed: false });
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
    reply: `I read this as ${/^[aeiou]/i.test(TYPE_NAMES[type]) ? "an" : "a"} ${TYPE_NAMES[type].toLowerCase()} with ${storeys} ${storeys > 1 ? "storeys" : "storey"}${beds && type === "house" ? ` and ${beds} bedrooms` : ""}${flats ? `, ${flats.total} ${flats.total > 1 ? "flats" : "flat"}${flats.perFloor ? `, ${flats.perFloor} on each floor` : ""}` : ""}${b.stairs ? `, ${b.stairs === 1 ? "one stair" : "two stairs"}` : ""}, ${rooms} spaces in all. Please check the room list and the assumptions, and correct anything I missed.`,
    questions: b.budget ? [] : ["Do you have a budget in mind?"],
  };
}

export interface EditReply { edits: Edit[]; reply: string; view?: ViewId; /** The reply is a question. Nothing was understood well enough to change. */ ask?: true }
const CATS: [RegExp, Edit & { type: "addRoom" } extends infer T ? T extends { category: infer C } ? C : never : never, number][] = [[/bed/i, "sleeping", 14], [/bath|toilet|wc|shower/i, "wet", 6], [/kitchen/i, "kitchen", 14], [/store|storage|closet|pantry/i, "storage", 6], [/class/i, "teaching", 55], [/consult|treat|ward/i, "care", 16], [/shop/i, "retail", 40], [/office|study|meeting/i, "work", 14], [/living|lounge/i, "living", 22]];

const FLOOR_WORDS: [RegExp, string][] = [[/walnut/, "walnut"], [/ash|pale wood/, "ash"], [/oak|wood|timber/, "oak"], [/porcelain|white tile/, "porcelain"], [/slate/, "slate"], [/terracotta/, "terracotta"], [/marble/, "marble"], [/terrazzo/, "terrazzo"], [/concrete/, "concrete"], [/carpet/, "carpetgrey"], [/tile/, "porcelain"]];
const SIDE_WORDS: [RegExp, "N" | "S" | "E" | "W"][] = [[/\b(back|rear|north)\b/, "N"], [/\b(right|east)\b/, "E"], [/\b(left|west)\b/, "W"], [/\b(front|south)\b/, "S"]];
/** Requests about looks, sizes, finishes, furniture and openings. Returns true when it understood one. */
function extra(t: string, m: BuildingModel, levelId: string, findRoom: (p: string) => { id: string } | null, edits: Edit[], pickedId?: string): boolean {
  const start = edits.length, style = STYLE_IDS.find((s) => t.includes(s) || t.includes(STYLES[s].name.toLowerCase())), place = /\b(?:in|inside|into|to|of|for) (?:the |my |our )?([a-z0-9’ -]+?)(?: with | to | and |[,.]|$)/.exec(t), room = place ? findRoom(place[1]) : null;
  if (style && /style|look|make|turn|use|change/.test(t)) edits.push({ type: "setStyle", style });
  const wide = /(\d+(?:\.\d+)?) ?(?:m|metres|meters) wide/.exec(t), deep = /(\d+(?:\.\d+)?) ?(?:m|metres|meters) deep/.exec(t);
  if (/building|house|\bit\b|whole|clinic|school|office/.test(t) && !room && (wide || deep)) edits.push({ type: "resizeBuilding", ...(wide ? { width: Number(wide[1]) } : {}), ...(deep ? { depth: Number(deep[1]) } : {}) });
  const shape = /\b([lut])[ -]?shaped?\b/.exec(t); if (shape) edits.push({ type: "setShape", shape: shape[1].toUpperCase() as "L", side: /back|rear/.test(t) ? "N" : "S", depth: 2 });
  if (/floor(ing)?s?\b/.test(t) && !/add|remove|another|storey/.test(t)) { const f = FLOOR_WORDS.find(([re]) => re.test(t)), any = room ?? m.rooms.find((r) => r.levelId === levelId && r.role === "room"); if (f && any) edits.push({ type: "setFinish", roomId: any.id, surface: "floor", finish: f[1] as "oak", scope: room ? "room" : "building" }); }
  // With no room named, a door, window or piece of furniture goes in the room that is picked.
  const host = room ?? (place || !pickedId ? null : { id: pickedId });
  if (host && /\b(add|put|place)\b/.test(t)) {
    if (/\bwindow/.test(t)) edits.push(...sides(m, host.id, t).map((f): Edit => ({ type: "addOpening", roomId: host.id, other: `out:${f}`, kind: "window" })).slice(0, 1));
    else { const said = /\b(?:add|put|place) (?:an? |the )?([a-z -]+?) (?:in|inside|into|to)\b/.exec(t)?.[1].trim(), kind = said && ITEM_KINDS.find((k) => k === said.replace(/ /g, "") || CATALOG[k].name.toLowerCase() === said) || said && ITEM_KINDS.find((k) => CATALOG[k].name.toLowerCase().includes(said)); if (kind) edits.push({ type: "addItem", roomId: host.id, kind }); }
  }
  if (host && /\bfurnish/.test(t)) edits.push({ type: "furnishRoom", roomId: host.id, mode: "suggest" });
  return edits.length > start;
}
function sides(m: BuildingModel, roomId: string, t: string) { const r = m.rooms.find((x) => x.id === roomId)!, l = m.levels.find((x) => x.id === r.levelId)!, said = SIDE_WORDS.find(([re]) => re.test(t))?.[1], free = FACES.filter((f) => outsideWall(r, l, f)); return said && free.includes(said) ? [said] : free; }
/** `selectedRoomId` is the room picked in the drawing. It answers "which room?" when the words do not. */
export function demoEdits(message: string, m: BuildingModel, levelId: string, selectedRoomId?: string | null): EditReply {
  const t = message.toLowerCase(), edits: Edit[] = [];
  // "Show me the plumbing" changes what is on screen and nothing in the design.
  const ask = /^\s*(?:please\s+|can you\s+|could you\s+)?(?:show|open|display|view|see|go to|take me to|let me see|switch to)\b/.exec(t), wanted = ask ? VIEW_WORDS.find(([re]) => re.test(t.slice(ask[0].length))) : null;
  if (wanted) return { edits: [], view: wanted[1], reply: `Showing the ${VIEW_NAMES[wanted[1]].plain.toLowerCase()}.` };
  const level = m.levels.find((l) => t.includes(l.name.toLowerCase())) ?? m.levels.find((l) => l.id === levelId)!;
  const named = m.rooms.filter((r) => t.includes(r.name.toLowerCase())).sort((a, b) => b.name.length - a.name.length || Number(b.levelId === level.id) - Number(a.levelId === level.id));
  // Rooms whose name shares a word with the request. One match is clear. Several need a question, unless a room is picked.
  const said = m.rooms.filter((r) => r.levelId === level.id && canResize(r, m) && r.name.toLowerCase().split(/\W+/).some((w) => w.length > 3 && t.includes(w))), picked = selectedRoomId ? m.rooms.find((r) => r.id === selectedRoomId) : undefined;
  const loose = named[0] ?? (picked && said.includes(picked) ? picked : said.length === 1 ? said[0] : picked && !said.length && /\b(it|this|that)\b/.test(t) ? picked : undefined);
  const WHICH = " Select the room in the drawing or the list, then press Preview change again.";
  const question = !loose && /remove|delete|rename|\bcall\b|bigger|larger|wider|longer|increase|smaller|narrower|reduce|shrink/.test(t) ? (said.length > 1 ? `Which room do you mean: ${said.map((r) => r.name).join(", ")}?${WHICH}` : /\b(it|this|that)\b/.test(t) ? `Which room do you mean?${WHICH}` : null) : null;
  const pool = m.rooms.filter((r) => r.role === "room"), here = pool.filter((r) => r.levelId === level.id), big = (list: typeof pool) => [...list].sort((a, b) => area(b) - area(a))[0] ?? null;
  /** Finds the room a person means by words like "the master bedroom" or "the bathroom". */
  const findRoom = (phrase: string) => {
    const key = phrase.replace(/^(the|my|our|a|an)\s+/, "").trim(); if (!key) return null;
    if (/^(master|main|primary)\b/.test(key)) return big(here.filter((r) => r.category === "sleeping")) ?? big(pool.filter((r) => r.category === "sleeping"));
    const words = key.split(/\s+/).filter((w) => w.length > 2), has = (r: (typeof pool)[number], re: (w: string) => boolean) => words.length > 0 && words.every(re) && !!r.name;
    for (const list of [here, pool]) { const whole = list.filter((r) => r.name.toLowerCase().includes(key)); if (whole.length) return big(whole); const some = list.filter((r) => has(r, (w) => r.name.toLowerCase().includes(w.replace(/s$/, "")))); if (some.length) return big(some); }
    return null;
  };
  const nest0 = /\badd (?:an? |another |one more )?([a-z’ -]+?) (?:in|inside|into|within|to) (?:the |my |our )?([a-z0-9’ -]+?)(?: with | of |[,.]|$)/.exec(t), mover = /\b(?:move|put|place|shift) (?:the |my |our )?([a-z0-9’ -]+?) (next to|beside|near|before|after|by) (?:the |my |our )?([a-z0-9’ -]+?)(?:[,.]|$)/.exec(t);
  // A sofa or a window is not a room to carve out.
  const VANITY = /make-?up|vanity|dressing table/, vanityAsk = /\b(add|put|place|need|want)\b/.test(t) && VANITY.test(t), vanityHost = vanityAsk ? (nest0 && VANITY.test(nest0[1]) ? findRoom(nest0[2]) : loose ?? findRoom("ensuite")) : null;
  // A makeup area or vanity is a piece of furniture, not a room of its own.
  if (vanityAsk && !vanityHost) return { edits: [], ask: true, reply: `Which room should the vanity go in?${WHICH} Or say for example \u201Cadd a vanity in the ensuite\u201D.` };
  const nest = nest0 && !VANITY.test(nest0[1]) && !/window|door/.test(nest0[1]) && !ITEM_KINDS.some((k) => k === nest0[1].replace(/ /g, "") || CATALOG[k].name.toLowerCase().includes(nest0[1].trim())) ? nest0 : null;
  const inner = nest ? findRoom(nest[2]) : null, mover1 = mover ? findRoom(mover[1]) : null, mover2 = mover ? findRoom(mover[3]) : null;
  // "A bedroom with an ensuite", "bedroom ensuite", "ensuite bedroom": one request, a bedroom and the bathroom inside it.
  const suiteBed = /\b((?:[a-z-]+ ){0,2})bed ?room\b(?: of \d+(?:\.\d+)? ?(?:m2|m\u00B2|sq\w*(?: ?m\w*)?))?(?: with| having| including| plus| and| that has| which has)? ?(?:an? |its own |their own |own |attached |private |a private |a separate )*(?:en-?suite|bath ?room|shower room)\b|\b(?:en-?suite|ensuite) bed ?room\b/.exec(t);
  if (suiteBed && !vanityHost) {
    const label = standardFor(`${suiteBed[1] ?? ""}bedroom`)?.label ?? "Bedroom", numbered = m.rooms.filter((r) => /^bed ?room( \d+)?$/i.test(r.name)).map((r) => Number(/\d+/.exec(r.name)?.[0] ?? 1));
    const name = label === "Bedroom" && numbered.length ? `Bedroom ${Math.max(...numbered) + 1}` : label, size = /(\d+(?:\.\d+)?) ?(?:m2|m\u00B2|sq)/.exec(t);
    edits.push({ type: "addRoom", levelId: level.id, name, category: "sleeping", area: size ? Number(size[1]) : standardFor(name)?.area ?? 14, ensuite: true });
  } else if (vanityHost) edits.push({ type: "addItem", roomId: vanityHost.id, kind: vanityHost.category === "wet" ? "vanity" : "dresser" });
  else if (nest && inner && !m.levels.some((l) => nest[2].includes(l.name.toLowerCase()))) {
    const name = nest[1].trim().slice(0, 40), size = /(\d+(?:\.\d+)?) ?(?:m2|m²|sq)/.exec(t);
    edits.push({ type: "addRoomInside", hostId: inner.id, name: name[0].toUpperCase() + name.slice(1), ...(standardFor(name) ? {} : { category: "flexible" as const }), area: sizeFor(name, size ? Number(size[1]) : null) });
  } else if (extra(t, m, level.id, findRoom, edits, picked?.id)) { /* style, size, finishes, furniture or openings */ }
  else if (mover && mover1 && mover2 && mover1.id !== mover2.id) edits.push({ type: "moveRoom", roomId: mover1.id, nearId: mover2.id, after: mover[2] !== "before" });
  else if (/add (another |a |one more )?(floor|storey|level)/.test(t)) edits.push({ type: "addFloor" });
  else if (/(remove|delete) (the )?(top|last|upper) (floor|storey)/.test(t)) edits.push({ type: "removeFloor" });
  else if (/roof/.test(t) && /flat|gable|pitched|hip/.test(t)) edits.push({ type: "setRoof", roof: /flat/.test(t) ? "flat" : /hip/.test(t) ? "hip" : "gable" });
  else if (/\badd\b.*\b(windows?|doors?)\b/.test(t)) return { edits: [], ask: true, reply: `Which room should it go in?${WHICH} Or say for example \u201Cadd a window in the kitchen\u201D.` };
  else if (/\badd\b/.test(t)) {
    const name = (/add (?:an? |another |one more )?([a-z' -]+?)(?: of | on | to | in |,|\.|\d|$)/.exec(t)?.[1] ?? "room").trim().slice(0, 40);
    const cat = CATS.find(([re]) => re.test(name)), size = /(\d+(?:\.\d+)?) ?(?:m2|m²|sq)/.exec(t);
    const std = standardFor(name);
    edits.push({ type: "addRoom", levelId: level.id, name: name[0].toUpperCase() + name.slice(1), category: std?.category ?? cat?.[1] ?? "flexible", area: size ? Number(size[1]) : std?.area ?? cat?.[2] ?? 12 });
  } else if (question) return { edits: [], ask: true, reply: question };
  else if (loose && /remove|delete/.test(t)) edits.push({ type: "removeRoom", roomId: loose.id });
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
  if (!edits.length) return { edits: [], reply: "Demo mode did not understand that. Try “make the kitchen bigger”, “Nordic style”, “make the house 14 m wide”, “add a sofa to the living room”, “rename Bedroom 1 to Guest room” or “add another floor”." };
  try { edits.reduce((x, e) => applyEdit(x, e).model, m); } catch (e) { if (e instanceof EditError) return { edits: [], reply: e.message }; throw e; }
  return { edits, reply: "Here is a preview. Nothing changes until you apply it." };
}
