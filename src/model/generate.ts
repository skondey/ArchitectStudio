// Turns a confirmed brief into a coordinated building model.
//
// Method: every floor is a rectangle cut into strips. Rooms fill the strips and
// open onto a corridor, stairs and lifts sit at the same place on every floor,
// and no floor is wider than the floor below it. Because the strips tile the
// floor exactly, rooms can never overlap or leave gaps. Several strip depths are
// tried and scored; the best one is kept. The result is a concept, not a
// structural or code-checked design.
import { area, courtWall, EPS, FACES, outsideWall, round, segmentLength, sharedWall } from "./geometry";
import type { Brief, BuildingModel, Level, Opening, Room, Space } from "./schema";

export type LayoutKind = BuildingModel["layout"];
export const LAYOUTS: { kind: LayoutKind; name: string; about: string }[] = [
  { kind: "compact", name: "Compact", about: "Rooms on both sides of a central corridor. Keeps more of the plot free." },
  { kind: "slim", name: "Long and slim", about: "Shallower rooms with more outside wall, for daylight and cross breeze. Uses a wider front." },
  { kind: "courtyard", name: "Courtyard", about: "Rooms around a private open courtyard. Covers more ground." },
];

interface Item { small?: boolean; name: string; category: Room["category"]; area: number; stepFree: boolean; spaceId: string | null; bedrooms: number; role: Room["role"] }
interface FloorPlan { index: number; items: Item[] }

const PUBLIC = (b: Brief) => b.buildingType !== "house";
const isBig = (i: Item) => i.area >= 160 && i.category !== "dwelling";
const MIN_WIDTH = 1.5;
/** Architects draw in steps of 0.1 m, so every room and floor size is rounded to that. */
const up1 = (v: number) => Math.ceil(v * 10 - 1e-9) / 10, near1 = (v: number) => Math.round(v * 10) / 10;
/** Small wet rooms, stores and services stay short, with a lobby in front, so a toilet is never a long thin slot. */
const smallDepth = (i: Item) => Math.min(3.2, Math.max(2.1, Math.sqrt(i.area * 1.7)));
const isSmall = (i: Item) => i.small === true;

const expand = (s: Space, limit = 8): Item[] => Array.from({ length: s.count }, (_, i) => ({
  small: s.area <= limit && ["wet", "storage", "service"].includes(s.category),
  name: s.count > 1 ? `${s.name} ${i + 1}` : s.name, category: s.category, area: s.area,
  stepFree: s.stepFree, spaceId: s.id, bedrooms: s.bedrooms, role: "room" as const,
}));

/** Decides which floor each room goes on, sharing the free rooms out evenly. */
export function assignFloors(b: Brief): FloorPlan[] {
  const floors: FloorPlan[] = [];
  for (let i = -b.basements; i < b.storeys; i++) floors.push({ index: i, items: [] });
  const at = (i: number) => floors[i + b.basements];
  const load = (f: FloorPlan) => f.items.reduce((n, i) => n + i.area, 0);
  at(0).items.push({ name: b.buildingType === "apartments" ? "Shared lobby" : "Entrance hall", category: "circulation", area: PUBLIC(b) ? 18 : 8, stepFree: true, spaceId: null, bedrooms: 0, role: "entrance" });
  const free: { item: Item; upper: boolean }[] = [];
  for (const s of b.spaces) {
    if (s.category === "outdoor" || (s.category === "parking" && s.floor !== "basement")) continue;
    if (s.floor === "every") { for (let i = 0; i < b.storeys; i++) at(i).items.push(...expand(s, b.buildingType === "house" ? 5 : 8).map((x) => ({ ...x }))); continue; }
    for (const item of expand(s, b.buildingType === "house" ? 5 : 8)) {
      if (s.floor === "basement" && b.basements) floors.slice(0, b.basements).sort((p, q) => load(p) - load(q))[0].items.push(item);
      else if (s.floor === "ground" || b.storeys === 1 || s.floor === "basement" || (s.floor === "any" && s.stepFree && b.storeys < 4) || (s.floor === "any" && isBig(item))) at(0).items.push(item);
      else if (s.floor === "top") at(b.storeys - 1).items.push(item);
      else free.push({ item, upper: s.floor === "upper" });
    }
  }
  free.sort((p, q) => Number(q.upper) - Number(p.upper) || q.item.area - p.item.area);
  for (const { item, upper } of free) {
    const options = floors.filter((f) => f.index >= (upper ? 1 : 0));
    options.sort((p, q) => load(p) - load(q) || p.index - q.index)[0].items.push(item);
  }
  return floors;
}

/** Small seeded random source (mulberry32), so a variant number always gives the same plan. */
function seeded(seed: number) {
  return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** A number from 0 to 1 that depends only on the variant and the keys, never on call order. */
function noise(variant: number, ...keys: string[]) {
  let h = 2166136261;
  for (const ch of `${variant}|${keys.join("|")}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return seeded(h)();
}

interface Slot { strip: string; start: number; length: number; depth: number; vertical: boolean; fixed: number }
interface Placed { item: Item; slot: Slot; length: number; offset: number }

/** Shares rooms between slots, then stretches each slot's rooms to fill it exactly.
 *  A variant above 0 nudges slot costs, the order of room kinds and the entrance position, so the rooms end up arranged differently. */
function pack(items: Item[], slots: Slot[], back: (i: Item, s: Slot) => number, variant = 0): Placed[] | null {
  /** Length a room needs in a slot, allowing for the porch or veranda in front of it. */
  const long = (i: Item, s: Slot) => i.area / Math.min(s.depth - back(i, s), !s.vertical && isSmall(i) ? smallDepth(i) : Infinity);
  const usable = slots.filter((s) => s.length > EPS);
  if (!usable.length) return items.length ? null : [];
  const demand = new Map(usable.map((s) => [s, [] as Item[]]));
  const need = (s: Slot) => demand.get(s)!.reduce((n, i) => n + Math.max(MIN_WIDTH, long(i, s)), 0);
  const total = usable.reduce((n, s) => n + s.length, 0);
  const wanted = items.reduce((n, i) => n + i.area, 0) / (usable.reduce((n, s) => n + s.length * s.depth, 0) / total);
  const scale = total / Math.max(wanted, 0.1);
  for (const item of [...items].sort((a, b) => b.area - a.area)) {
    let best: Slot | null = null, cost = Infinity;
    for (const s of usable) {
      const w = Math.max(MIN_WIDTH, long(item, s) * Math.min(scale, 1.3)), deep = s.depth - back(item, s);
      const aspect = Math.max(w / deep, deep / w);
      const over = Math.max(0, need(s) * Math.min(scale, 1.3) + w - s.length) / s.length;
      const c = over * 40 + (aspect - 1) + (item.role === "entrance" && s.strip !== "S" ? 100 : 0) + (back(item, usable[0]) && s !== usable[0] ? 2.5 : 0) + need(s) / s.length + (variant ? noise(variant, "side", item.category, s.strip) * 4 + noise(variant, "slot", item.name, s.strip) * 1.5 : 0);
      if (c < cost) { cost = c; best = s; }
    }
    demand.get(best!)!.push(item);
  }
  const out: Placed[] = [];
  for (const s of usable) {
    const list = demand.get(s)!;
    const sum = need(s);
    // Leftover length becomes a flexible room instead of stretching rooms too far.
    if (!list.length || s.length / sum > 1.45) {
      const spare = list.length ? s.length - sum * 1.12 : s.length;
      if (spare >= 1.8 || !list.length) list.push({ name: "Flexible room", category: "flexible", area: Math.max(spare, MIN_WIDTH) * s.depth, stepFree: false, spaceId: null, bedrooms: 0, role: "room" });
    }
    const order = [...list].sort((a, b) => rank(a, variant) - rank(b, variant));
    if (variant && noise(variant, "flip", s.strip) > 0.5) order.reverse();
    const raw = order.map((i) => Math.max(MIN_WIDTH, long(i, s)));
    const k = s.length / raw.reduce((a, b) => a + b, 0);
    if (Math.min(...raw) * k < 0.9) return null;
    let at = s.start;
    order.forEach((item, i) => {
      const length = i === order.length - 1 ? round(s.start + s.length - at, 2) : near1(raw[i] * k);
      out.push({ item, slot: s, length, offset: at });
      at += length;
    });
  }
  return out;
}
const ORDER: Room["category"][] = ["circulation", "living", "kitchen", "retail", "assembly", "teaching", "care", "work", "dwelling", "sleeping", "flexible", "wet", "service", "storage", "parking", "outdoor"];
/** Where a room sits along its strip. Variant 0 keeps the entrance first and the kinds in the order above. */
const rank = (i: Item, variant = 0) => {
  if (!variant) return i.role === "entrance" ? -1 : ORDER.indexOf(i.category);
  if (i.role === "entrance") return [-1, ORDER.length / 2, ORDER.length + 1][Math.floor(noise(variant, "entrance") * 3)];
  return ORDER.indexOf(i.category) * 0.3 + noise(variant, "order", i.category) * ORDER.length;
};

/** Where the front steps back. People arrive under cover, sit outside in the
 *  shade and get a balcony with the main bedroom, so the front has depth. */
function setback(b: Brief, kind: LayoutKind, floor: FloorPlan, item: Item, s: Slot): number {
  if (s.vertical || floor.index < 0) return 0;
  const fit = (want: number, keep: number) => (s.depth - want >= keep ? want : s.depth - keep >= 0.9 ? round(s.depth - keep, 2) : 0);
  if (item.role === "entrance") return floor.index === 0 && s.strip === "S" ? fit(b.buildingType === "house" ? 1.5 : 1.8, 1.7) : 0;
  if (b.buildingType === "hotel") return item.category === "sleeping" && !item.stepFree ? fit(1.3, 3.6) : 0;
  if (b.buildingType !== "house" || s.strip !== "S") return 0;
  if (floor.index === 0) return item.category === (kind === "compact" ? "kitchen" : "living") ? fit(1.5, 2.6) : 0;
  return item === floor.items.filter((i) => i.category === "sleeping").sort((p, q) => q.area - p.area)[0] ? fit(1.5, 2.8) : 0;
}

interface Shape { stretch: number; north: number; south: number; corridor: number; courtDepth: number }
interface Candidate { model: BuildingModel; score: number }

function storeyHeight(b: Brief, floor: FloorPlan) {
  if (floor.items.some((i) => ["assembly", "parking"].includes(i.category) || isBig(i))) return b.buildingType === "house" ? 3.2 : 4.5;
  return ["house", "apartments", "hotel"].includes(b.buildingType) ? 3.2 : 3.6;
}

function build(b: Brief, floors: FloorPlan[], kind: LayoutKind, shape: Shape, variant: number): Candidate | null {
  const { north, south, corridor } = shape;
  const court = kind === "courtyard";
  const depth = court ? north + corridor + shape.courtDepth + corridor + south : north + corridor + south;
  const levelsTotal = b.storeys + b.basements;
  const stairW = levelsTotal > 1 ? near1(Math.max(2.4, Math.min(4.8, 15 / north))) : 0;
  // The number of stairs and the lifts are planning assumptions that a specialist must confirm.
  const second = levelsTotal > 1 && (b.stairs ? b.stairs === 2 : PUBLIC(b));
  const lifts = levelsTotal > 1 && (b.storeys >= 4 || (PUBLIC(b) && levelsTotal > 1)) ? Math.min(4, 1 + Math.floor(b.storeys / 10)) : 0;
  const liftW = lifts ? round(lifts * 2.2, 2) : 0;
  const coreW = stairW + liftW;

  const big = floors.map((f) => (court ? [] : f.items.filter(isBig)));
  const normal = floors.map((f, i) => f.items.filter((x) => !big[i].includes(x)));
  const side = court ? south : 0; // depth of the east and west wings
  const bandNeed = normal.map((items) => {
    const a = items.reduce((n, i) => n + i.area, 0);
    if (!court) return (a * shape.stretch + (coreW + (second ? stairW : 0)) * north) / (north + south);
    const wings = 2 * side * shape.courtDepth;
    return Math.max(2 * side + 2 * corridor + 3, (Math.max(0, a * shape.stretch - wings) + (coreW + (second ? stairW : 0)) * north) / (north + south));
  });
  const minBand = Math.max(6, coreW + (second ? stairW : 0) + (second ? 3 : 0));
  const band = bandNeed.map((w) => up1(Math.max(minBand, w)));
  const block = big.map((items) => up1(items.reduce((n, i) => n + i.area, 0) / depth));
  // No floor may be wider than the one below it.
  for (let i = floors.length - 2; i >= 0; i--) {
    const above = band[i + 1] + block[i + 1], here = band[i] + block[i];
    if (above > here || here - above < 3) band[i] += Math.max(0, above - here);
    if (band[i] + block[i] - above > 0 && band[i] + block[i] - above < 2.5 && !block[i]) band[i] = above - block[i];
  }
  if (court) band.fill(Math.max(...band));
  const width = band.map((w, i) => round(up1(w + block[i]), 2));
  const bandW = band.map((w, i) => round(width[i] - block[i], 2));
  if (Math.max(...width) > 400) return null;
  const stair2x = second ? round(Math.floor((Math.min(...bandW) - stairW) * 10) / 10, 2) : 0;
  // Some variants put a single stair core in the middle of the back strip instead of at one end, so the corridor serves two wings.
  const mid = variant > 0 && levelsTotal > 1 && !second && noise(variant, "core") > 0.5 ? near1(Math.max(0, (Math.min(...bandW) - coreW) / 2)) : 0, coreX = mid >= 2 * MIN_WIDTH ? mid : 0;

  let counter = 1;
  const nid = (p: string) => `${p}${counter++}`;
  const levels: Level[] = [];
  const rooms: Room[] = [];
  let penalty = 0, short = 0, z = 0;
  const heights = floors.map((f) => storeyHeight(b, f));
  for (let i = 0; i < b.basements; i++) z -= heights[i];

  for (const [i, floor] of floors.entries()) {
    const level: Level = { id: `L${floor.index}`, index: floor.index, name: floorName(floor.index), elevation: round(z), height: heights[i], width: width[i], depth: round(depth) };
    z += heights[i];
    levels.push(level);
    const add = (r: NewRoom) => {
      const room: Room = { ...FRESH, ...r, id: nid("R"), levelId: level.id, x: round(r.x), y: round(r.y), w: round(r.w), d: round(r.d) };
      rooms.push(room);
      return room;
    };
    const fixed = (name: string, role: Room["role"], strip: string, x: number, y: number, w: number, d: number) =>
      add({ name, category: "circulation", x, y, w, d, strip, role, stepFree: role !== "stair", spaceId: null, target: null, unit: null, setback: 0, within: null });

    const W = bandW[i], y2 = depth - south;
    if (stairW) fixed("Stair 1", "stair", "core", coreX, 0, stairW, north);
    if (liftW) fixed(lifts > 1 ? `Lifts (${lifts})` : "Lift", "lift", "core", coreX + stairW, 0, liftW, north);
    if (second) fixed("Stair 2", "stair", "core", stair2x, 0, stairW, north);
    if (court) {
      fixed("Corridor north", "corridor", "corridor", 0, north, W, corridor);
      fixed("Corridor west", "corridor", "corridor", side, north + corridor, corridor, shape.courtDepth);
      fixed("Corridor east", "corridor", "corridor", W - side - corridor, north + corridor, corridor, shape.courtDepth);
      fixed("Corridor south", "corridor", "corridor", 0, y2 - corridor, W, corridor);
    } else fixed("Corridor", "corridor", "corridor", 0, north, W, corridor);

    const slot = (strip: string, start: number, length: number, d: number, vertical = false, at = 0): Slot => ({ strip, start: round(start), length: round(length), depth: d, vertical, fixed: at });
    const slots: Slot[] = [slot("S", 0, W, south, false, y2)];
    if (second) slots.push(slot("N1", coreW, stair2x - coreW, north), slot("N2", stair2x + stairW, W - stair2x - stairW, north));
    else if (coreX) slots.push(slot("N1", 0, coreX, north), slot("N2", coreX + coreW, W - coreX - coreW, north));
    else slots.push(slot("N1", coreW, W - coreW, north));
    if (court) slots.push(slot("W", north + corridor, shape.courtDepth, side, true, 0), slot("E", north + corridor, shape.courtDepth, side, true, W - side));
    if (slots.some((s) => s.length > EPS && s.length < MIN_WIDTH)) return null;
    const back = (item: Item, s: Slot) => setback(b, kind, floor, item, s), placed = pack(normal[i], slots, back, variant);
    if (!placed) return null;
    for (const p of placed) {
      const sb = back(p.item, p.slot);
      const rect = p.slot.vertical ? { x: p.slot.fixed, y: p.offset, w: side, d: p.length } : { x: p.offset, y: p.slot.fixed + (p.slot.strip === "S" ? 0 : sb), w: p.length, d: round(p.slot.depth - sb) };
      const got = area(rect), ratio = got / p.item.area, aspect = Math.max(rect.w / rect.d, rect.d / rect.w);
      // Rooms well below the size asked for count heavily against a layout.
      if (ratio < 0.905 && p.item.role === "room") short++;
      penalty += Math.abs(Math.log(ratio)) * 2 + (ratio < 0.92 && p.item.role === "room" ? 4 : 0) + Math.max(0, aspect - 1.6) ** 1.5 * (["living", "kitchen", "sleeping", "teaching"].includes(p.item.category) ? 3 : 1) + (p.item.category === "flexible" ? 1 : 0);
      const base = { name: p.item.name, category: p.item.category, ...rect, strip: p.slot.strip, role: p.item.role, stepFree: p.item.stepFree, spaceId: p.item.spaceId, target: p.item.role === "room" && p.item.spaceId ? p.item.area : null, unit: null, setback: sb, within: null };
      if (p.item.category === "dwelling") splitFlat(add, base, p.item, p.slot, nid("U"), floor.index >= 0 && !p.slot.vertical, variant > 0 && noise(variant, "flat", p.slot.strip, p.item.name) > 0.5);
      else if (isSmall(p.item) && !p.slot.vertical && !sb && base.d - up1(Math.max(1.8, p.item.area / base.w)) >= 1.2) {
        // The room keeps a sensible depth at the outside wall. The rest of the strip is a lobby by the corridor.
        const dn = up1(Math.max(1.8, p.item.area / base.w)), lobbyD = round(base.d - dn, 2), front = p.slot.strip === "S";
        const lobby = add({ ...base, name: `${p.item.name} lobby`, category: "circulation", spaceId: null, target: null, stepFree: p.item.stepFree, y: front ? base.y : round(base.y + dn, 2), d: lobbyD });
        add({ ...base, y: front ? round(base.y + lobbyD, 2) : base.y, d: dn, within: lobby.id });
      } else add(base);
    }
    let x = W;
    for (const item of big[i]) {
      const w = item === big[i].at(-1) ? round(width[i] - x, 2) : up1(item.area / depth);
      const aspect = Math.max(w / depth, depth / w);
      penalty += Math.max(0, aspect - 1.8) * 3;
      add({ name: item.name, category: item.category, x, y: 0, w, d: depth, strip: "block", role: "room", stepFree: item.stepFree, spaceId: item.spaceId, target: item.area, unit: null, setback: 0, within: null });
      x += w;
    }
  }

  const ground = width[b.basements];
  const outside: BuildingModel["outside"] = [];
  const cars = b.spaces.filter((s) => s.category === "parking" && !(s.floor === "basement" && b.basements)).reduce((n, s) => n + s.count, 0);
  if (cars) {
    const perRow = Math.max(1, Math.min(cars, Math.floor((cars > 3 ? ground : 6) / 2.6)));
    const rowsN = Math.ceil(cars / perRow);
    const nearby = cars <= 3;
    outside.push({ id: nid("X"), kind: "parking", name: cars === 1 ? "Parking space" : `Parking, ${cars} spaces`, x: nearby ? ground + 1 : 0, y: nearby ? depth - 5.5 : depth + 5, w: round(perRow * 2.6), d: rowsN * 5.5 + Math.floor(rowsN / 2) * 6, bays: cars });
  }
  const terrace = b.spaces.filter((s) => s.category === "outdoor");
  let tx = 0;
  for (const s of terrace) {
    const a = s.area * s.count, d = Math.min(8, Math.max(2.5, Math.sqrt(a / 2))), w = Math.min(a / d, Math.max(ground - tx, 3));
    outside.push({ id: nid("X"), kind: "terrace", name: s.name, x: round(tx), y: round(-d), w: round(w), d: round(d), bays: 0 });
    tx += w + 1;
  }
  const W0 = bandW[b.basements];
  const model: BuildingModel = {
    schemaVersion: 1, layout: kind, roof: b.roof, levels, rooms, openings: [], outside,
    courtyard: court ? { x: round(side + corridor), y: round(north + corridor), w: round(W0 - 2 * (side + corridor)), d: shape.courtDepth } : null,
    style: b.roof === "flat" ? "contemporary" : b.roof === "hip" ? "tropical" : "nordic", outsideFinish: {}, pitch: null, furniture: [], nextId: 1,
  };
  if (court && model.courtyard!.w < 3) return null;
  model.nextId = counter;
  model.openings = autoOpenings(model);
  const footprint = ground * depth, rooflet = 2 * (ground + depth);
  const slender = Math.max(ground / depth, depth / ground);
  // Homes read better with somewhere to sit outside at the front of each floor.
  const flush = b.buildingType === "house" ? levels.filter((l) => l.index >= 0 && !rooms.some((r) => r.levelId === l.id && r.setback > 0 && r.role === "room")).length : 0;
  // Looks never outweigh the sizes people asked for.
  penalty = short * 25 + flush * 6 + penalty / Math.max(1, rooms.length) * 10 + Math.max(0, slender - (kind === "slim" ? 4 : 2.4)) * 1.5 + (rooflet / Math.sqrt(footprint)) * 0.1;
  return { model, score: penalty };
}

/** Fields every new room starts with. */
export const FRESH = { open: false, floor: null, wall: null, furnished: "auto" } as const;
type NewRoom = Omit<Room, "id" | "levelId" | keyof typeof FRESH>;
export const floorName = (i: number) => (i === 0 ? "Ground floor" : i < 0 ? (i === -1 ? "Basement" : `Basement ${-i}`) : `Floor ${i}`);

/** Divides one flat into rooms. The hall touches the corridor and every other room. */
function splitFlat(add: (r: NewRoom) => Room, base: NewRoom, item: Item, slot: Slot, unit: string, balcony: boolean, flip = false) {
  const len = slot.vertical ? base.d : base.w, dep = slot.vertical ? base.w : base.d;
  const beds = item.bedrooms, bathW = 2.2, hallD = 1.8;
  const bedLen = beds ? Math.min(4.2, Math.max(near1((len * 0.5) / beds), bathW + 1)) : 0;
  const live = beds ? len - bedLen * beds : len - bathW - 1.2;
  if (dep < 4.6 || live < 2.6) { add({ ...base, unit }); return; }
  const inner = !(slot.strip === "S" || slot.strip === "E"); // corridor is on the far side for N and W strips
  // u runs along the corridor, v runs away from it.
  const put = (name: string, category: Room["category"], u0: number, v: number, du: number, dv: number, sb = 0) => {
    // A flipped flat has the same rooms in the opposite order along the corridor, so its bedrooms sit against the other neighbour.
    const u = flip ? len - u0 - du : u0, v0 = inner ? dep - v - dv : v;
    const r = slot.vertical ? { x: base.x + v0, y: base.y + u, w: dv, d: du } : { x: base.x + u, y: base.y + v0, w: du, d: dv };
    add({ ...base, ...r, name: `${item.name}: ${name}`, category, role: "room", unit, target: null, setback: sb });
  };
  // Every flat that is deep enough gets a covered balcony off its living room.
  const v = beds ? 0 : hallD, sb = balcony && dep - v - 1.4 >= 3.4 ? 1.4 : 0;
  put("living and kitchen", "living", 0, v, beds ? live : len, dep - v - sb, sb);
  if (!beds) { put("hall", "circulation", 0, 0, len - bathW, hallD); put("bathroom", "wet", len - bathW, 0, bathW, hallD); return; }
  put("hall", "circulation", live, 0, len - live - bathW, hallD);
  put("bathroom", "wet", len - bathW, 0, bathW, hallD);
  for (let i = 0; i < beds; i++) put(`bedroom ${i + 1}`, "sleeping", live + bedLen * i, hallD, bedLen, dep - hallD);
}

const WINDOW: Partial<Record<Room["category"], { h: number; sill: number; share: number }>> = {
  living: { h: 1.9, sill: 0.4, share: 0.5 }, wet: { h: 0.6, sill: 1.6, share: 0.35 }, storage: { h: 0.6, sill: 1.6, share: 0.2 }, service: { h: 0.6, sill: 1.6, share: 0.25 },
  retail: { h: 2.4, sill: 0.3, share: 0.7 }, work: { h: 1.7, sill: 0.9, share: 0.6 }, teaching: { h: 1.7, sill: 0.9, share: 0.6 }, assembly: { h: 2, sill: 1, share: 0.4 },
};

/** Adds doors and windows from the room layout. Ids depend on the rooms they join, so they stay stable. */
export function autoOpenings(m: BuildingModel): Opening[] {
  const list: Opening[] = [], out = { push: (o: Omit<Opening, "style" | "fixed">) => list.push({ ...o, style: "auto", fixed: false }), some: (f: (o: Opening) => boolean) => list.some(f) };
  for (const level of m.levels) {
    const rooms = m.rooms.filter((r) => r.levelId === level.id);
    const corridors = rooms.filter((r) => r.role === "corridor");
    const door = (a: Room, b: Room, width: number, kind: Opening["kind"] = "door", at = 0.5) =>
      out.push({ id: `D-${a.id}-${b.id}`, levelId: level.id, kind, roomId: a.id, other: b.id, at, width: round(width, 2), height: 2.1, sill: 0 });
    for (const r of rooms) {
      if (r.role === "corridor") {
        for (const c of corridors) if (c.id > r.id && sharedWall(r, c)) { const s = segmentLength(sharedWall(r, c)!); door(r, c, Math.max(0.9, s - 0.1), "passage"); }
        continue;
      }
      const inUnit = r.unit ? rooms.filter((x) => x.unit === r.unit && x.id !== r.id) : [];
      const hall = inUnit.find((x) => x.category === "circulation");
      const parent = r.within ? rooms.find((x) => x.id === r.within) : null;
      if (parent) { const s = sharedWall(r, parent); if (s) door(r, parent, Math.min(r.stepFree || r.category === "care" ? 1.0 : r.category === "wet" ? 0.8 : 0.9, Math.max(0.6, segmentLength(s) - 0.1))); }
      else if (hall && r.category !== "circulation") { const s = sharedWall(r, hall); if (s && segmentLength(s) > 0.6) door(r, hall, Math.min(r.category === "wet" ? 0.8 : 0.9, segmentLength(s) - 0.05)); }
      else {
        const c = corridors.map((k) => ({ k, s: sharedWall(r, k) })).filter((x) => x.s).sort((p, q) => segmentLength(q.s!) - segmentLength(p.s!))[0];
        if (c) {
          const len = segmentLength(c.s!), wide = ["assembly", "retail", "parking"].includes(r.category) || r.role === "entrance";
          door(r, c.k, Math.min(wide ? 1.8 : r.stepFree || r.category === "care" ? 1.0 : 0.9, Math.max(0.6, len - 0.1)), r.role === "entrance" ? "passage" : "door", len > 4 ? 0.25 : 0.5);
        } else if (r.strip === "block") {
          const n = rooms.find((x) => x.strip === "block" && x.x < r.x && sharedWall(x, r)); if (n) door(r, n, 1.8);
        }
      }
      // Living and kitchen rooms side by side read as one open space.
      if (!r.unit && r.category === "living") for (const k of rooms) if (k.category === "kitchen" && !k.unit) { const s = sharedWall(r, k); if (s) door(r, k, Math.max(0.9, segmentLength(s) * 0.7), "passage"); }
      if (level.index < 0 || r.role === "lift") continue;
      const spec = WINDOW[r.category] ?? { h: 1.4, sill: 0.9, share: 0.45 };
      for (const f of FACES) {
        const s = outsideWall(r, level, f);
        if (!s) continue;
        const len = segmentLength(s);
        if (r.role === "entrance" && f === "S" && level.index === 0) { out.push({ id: `D-${r.id}-S`, levelId: level.id, kind: "door", roomId: r.id, other: "out:S", at: 0.5, width: round(Math.min(len - 0.3, len > 3.5 ? 1.8 : 1.1), 2), height: 2.3, sill: 0 }); continue; }
        // Rooms behind a veranda or balcony open onto it with full-height glass.
        const open = r.setback > 0 && f === (r.strip === "S" ? "S" : "N");
        const long = len >= Math.max(r.w, r.d) - EPS || !out.some((o) => o.roomId === r.id && o.kind === "window");
        if (len < 1.1 || (!long && r.category === "wet")) continue;
        const n = Math.max(1, Math.round(len / (open ? 6 : 4.5)));
        // Widths come in steps of 0.3 m, like windows people really order.
        const each = round(Math.min(len - 0.3, open ? 4.2 : 3, Math.max(0.6, Math.round((len * (open ? 0.72 : spec.share)) / n / 0.3) * 0.3)), 2);
        for (let i = 0; i < n; i++) out.push({ id: `W-${r.id}-${f}${i}`, levelId: level.id, kind: "window", roomId: r.id, other: `out:${f}`, at: round((i + 0.5) / n), width: each, height: open ? Math.min(2.4, level.height - 0.6) : Math.min(spec.h, level.height - 0.5 - spec.sill), sill: open ? 0.05 : spec.sill });
      }
      const cw = courtWall(r, m.courtyard);
      if (cw && r.strip !== "corridor") out.push({ id: `W-${r.id}-C`, levelId: level.id, kind: "window", roomId: r.id, other: "court", at: 0.5, width: round(Math.min(3, segmentLength(cw) * 0.5), 2), height: spec.h, sill: spec.sill });
    }
    for (const c of corridors) {
      const cw = level.index >= 0 ? courtWall(c, m.courtyard) : null;
      if (cw) out.push({ id: `W-${c.id}-C`, levelId: level.id, kind: "window", roomId: c.id, other: "court", at: 0.5, width: round(Math.min(10, segmentLength(cw) * 0.6), 2), height: 2.1, sill: 0.2 });
    }
  }
  return list;
}

/** Creates the best layout of the requested kind, or explains why it cannot.
 *  Variant 0 is the standard plan. A higher variant arranges the rooms differently and is repeatable. */
export function generateModel(brief: Brief, kind: LayoutKind, variant = 0): BuildingModel {
  if (!Number.isInteger(variant) || variant < 0) throw new Error("The variant must be a whole number, 0 or more.");
  const floors = assignFloors(brief);
  const house = brief.buildingType === "house";
  const residential = house || ["apartments", "hotel"].includes(brief.buildingType);
  const deep = kind === "slim" ? [3.2, 3.8, 4.5, 5] : house ? [3.2, 3.8, 4.4, 5, 5.6] : residential ? [4.8, 5.6, 6.4, 7.2] : [4, 5, 6, 7.2, 8.4];
  const corridor = house ? 1.3 : 2;
  const biggest = Math.max(...floors.map((f) => f.items.reduce((n, i) => n + i.area, 0)));
  const courts = kind === "courtyard" ? [4, 6, 8, 12, 18].filter((c, i) => i < 2 || c < Math.sqrt(biggest) * 0.8) : [0];
  let best: Candidate | null = null;
  const minFlat = floors.some((f) => f.items.some((i) => i.category === "dwelling")) ? 5.6 : 0;
  for (const north of deep.map((d) => Math.max(d, minFlat))) for (const south of deep.map((d) => Math.max(d, minFlat))) for (const courtDepth of courts) for (const stretch of [1, 1.07, 1.15, 1.24, 1.35, 1.5]) {
    const c = build(brief, floors, kind, { stretch, north, south, corridor, courtDepth }, variant);
    if (c && (!best || c.score < best.score)) best = c;
  }
  if (!best) throw new Error("No layout fits this brief. Try fewer rooms on one floor, or more floors.");
  return best.model;
}
