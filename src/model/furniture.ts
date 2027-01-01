// Furniture. Rooms start with a suggested arrangement worked out from their
// size and doors. The first time someone changes a piece, the arrangement is
// saved in the model and belongs to them from then on. Suggested pieces have
// steady ids, so the same piece can be picked before and after that.
import { CATALOG, COLORS, type ColorId, type ItemKind } from "./catalog";
import { isHorizontal, openingSegment, round, type ModelIndex } from "./geometry";
import type { BuildingModel, Item, Level, Room } from "./schema";

export type FurnitureKind = "wood" | "fabric" | "soft" | "white" | "rug" | "dark" | "metal" | "leaf" | "mirror" | "paint";
export type PartShape = "box" | "round" | "cyl" | "ball";
/** One simple solid of a piece. x east, y south, z above the floor, in metres. */
export interface Piece { x: number; y: number; w: number; d: number; z: number; h: number; kind: FurnitureKind; room: string; item: string; color?: string; shape?: PartShape }
export type Rect = { x: number; y: number; w: number; d: number };
type Rot = Item["rot"];
/** u runs along the wall with the door, v runs from that wall towards the window. */
type Spot = [u: number, v: number, du: number, dv: number];
/** Which side of its spot the back of a piece is on. */
type Back = "lo" | "hi" | "door" | "window";
const GAP = 0.18, MOST = 180;
export const hit = (a: Rect, b: Rect) => a.x < b.x + b.w - 0.01 && b.x < a.x + a.w - 0.01 && a.y < b.y + b.d - 0.01 && b.y < a.y + a.d - 0.01;
/** The floor a piece covers. */
export const footprint = (i: Pick<Item, "x" | "y" | "w" | "d" | "rot">): Rect => { const w = i.rot % 180 ? i.d : i.w, d = i.rot % 180 ? i.w : i.d; return { x: i.x - w / 2, y: i.y - d / 2, w, d }; };
export const isAuto = (itemId: string) => itemId.includes(".");

/** Floor that must stay clear in front of doors and open passages. */
export function doorZones(m: BuildingModel, ix: ModelIndex, level: Level): Map<string, Rect[]> {
  const out = new Map<string, Rect[]>();
  for (const o of m.openings) {
    if (o.levelId !== level.id || o.kind === "window") continue;
    const g = openingSegment(m, ix, o); if (!g) continue;
    // Small washrooms have less space to keep clear, or nothing would fit in them.
    for (const id of [o.roomId, o.other]) { const r = ix.rooms.get(id), reach = o.kind === "passage" ? 0.7 : r?.category === "wet" && r.w * r.d < 4 ? 0.62 : 1; out.set(id, [...(out.get(id) ?? []), isHorizontal(g) ? { x: g.x1, y: g.y1 - reach, w: g.x2 - g.x1, d: reach * 2 } : { x: g.x1 - reach, y: g.y1, w: reach * 2, d: g.y2 - g.y1 }]); }
  }
  return out;
}

/** Every piece on one floor: the saved ones, and suggestions for rooms nobody has furnished yet. */
export function itemsOn(m: BuildingModel, ix: ModelIndex, level: Level): Item[] {
  const zones = doorZones(m, ix, level), rooms = ix.byLevel.get(level.id) ?? [], hasKitchen = rooms.some((r) => r.category === "kitchen"), here = new Set(rooms.map((r) => r.id));
  return [...m.furniture.filter((i) => here.has(i.roomId)), ...rooms.flatMap((r) => (r.furnished === "auto" ? suggest(r, zones.get(r.id) ?? [], hasKitchen) : []))];
}
export function itemsIn(m: BuildingModel, ix: ModelIndex, r: Room): Item[] {
  if (r.furnished === "custom") return m.furniture.filter((i) => i.roomId === r.id);
  const level = ix.levels.get(r.levelId)!; return suggest(r, doorZones(m, ix, level).get(r.id) ?? [], (ix.byLevel.get(level.id) ?? []).some((x) => x.category === "kitchen"));
}
export function furnish(m: BuildingModel, ix: ModelIndex, level: Level): Piece[] { return itemsOn(m, ix, level).flatMap(parts); }

/** A free place for a new piece, against a wall when that suits it. Null when nothing fits. */
export function findPlace(r: Room, kind: ItemKind, size: { w: number; d: number }, others: Item[], clear: Rect[]): { x: number; y: number; rot: Rot } | null {
  const spec = CATALOG[kind], flat = "flat" in spec, taken = flat ? [] : others.filter((i) => !("flat" in CATALOG[i.kind])).map(footprint);
  const g = 0.12, step = 0.2, ok = (q: Rect) => q.x >= r.x + g - 0.01 && q.y >= r.y + g - 0.01 && q.x + q.w <= r.x + r.w - g + 0.01 && q.y + q.d <= r.y + r.d - g + 0.01 && (flat || (!clear.some((c) => hit(c, q)) && !taken.some((t) => hit(t, q))));
  const at = (cx: number, cy: number, rot: Rot) => { const q = footprint({ x: cx, y: cy, ...size, rot }); return ok(q) ? { x: round(cx), y: round(cy), rot } : null; };
  const range = (a: number, b: number) => { const n = Math.max(0, Math.floor((b - a) / step)), mid = (a + b) / 2, out = [mid]; for (let i = 1; i <= n / 2; i++) out.push(mid + i * step, mid - i * step); return b < a ? [] : [...out, a, b]; };
  if (spec.wall) for (const rot of [0, 180, 90, 270] as Rot[]) {
    const vertical = rot % 180 === 90, half = size.w / 2 + g, deep = size.d / 2 + g;
    for (const t of vertical ? range(r.y + half, r.y + r.d - half) : range(r.x + half, r.x + r.w - half)) { const hitAt = rot === 0 ? at(t, r.y + deep, rot) : rot === 180 ? at(t, r.y + r.d - deep, rot) : rot === 90 ? at(r.x + r.w - deep, t, rot) : at(r.x + deep, t, rot); if (hitAt) return hitAt; }
  }
  for (const rot of [0, 90] as Rot[]) { const q = footprint({ x: 0, y: 0, ...size, rot }); for (const y of range(r.y + q.d / 2 + g, r.y + r.d - q.d / 2 - g)) for (const x of range(r.x + q.w / 2 + g, r.x + r.w - q.w / 2 - g)) { const p = at(x, y, rot); if (p) return p; } }
  return null;
}

function suggest(r: Room, clear: Rect[], hasKitchen: boolean): Item[] {
  if (r.role !== "room" && r.role !== "entrance") return [];
  const side = r.strip === "W" || r.strip === "E" || r.strip === "block", L = side ? r.d : r.w, D = side ? r.w : r.d, area = L * D, flip = r.strip.startsWith("N") || r.strip === "W";
  const place = ([u, v, du, dv]: Spot): Rect => { const q = flip ? D - v - dv : v; return side ? { x: r.x + q, y: r.y + u, w: dv, d: du } : { x: r.x + u, y: r.y + q, w: du, d: dv }; };
  const turn = (b: Back): Rot => { const du = b === "lo" ? -1 : b === "hi" ? 1 : 0, dv0 = b === "door" ? -1 : b === "window" ? 1 : 0, dv = flip ? -dv0 : dv0, [x, y] = side ? [dv, du] : [du, dv]; return x > 0 ? 90 : x < 0 ? 270 : y > 0 ? 180 : 0; };
  const out: Item[] = [], taken: Rect[] = [];
  const free = (s: Spot, air = 0) => { const [u, v, du, dv] = s; if (u < GAP - 0.02 || v < GAP - 0.02 || u + du > L - GAP + 0.02 || v + dv > D - GAP + 0.02) return false; const p = place(s), q = { x: p.x - air, y: p.y - air, w: p.w + 2 * air, d: p.d + 2 * air }; return !clear.some((c) => hit(c, p)) && !taken.some((t) => hit(t, q)); };
  const put = (kind: ItemKind, s: Spot, back: Back, more: { h?: number; color?: ColorId; air?: number; loose?: boolean } = {}) => {
    const p = place(s), rot = turn(back), spec = CATALOG[kind], across = rot % 180 ? p.d : p.w, deep = rot % 180 ? p.w : p.d;
    if (!more.loose) taken.push(p);
    out.push({ id: `${r.id}.${out.length}`, roomId: r.id, kind, x: round(p.x + p.w / 2), y: round(p.y + p.d / 2), w: round(across, 2), d: round(deep, 2), h: more.h ?? spec.h, rot, color: more.color ?? spec.color });
  };
  /** Puts the piece in the first spot that is free. */
  const first = (kind: ItemKind, tries: [Spot, Back][], more: { h?: number; color?: ColorId; air?: number } = {}) => { const t = tries.find(([s]) => free(s, more.air)); if (!t) return null; put(kind, t[0], t[1], more); return t; };
  /** The same piece against either side wall, or below the window. n is its width and k its depth. */
  const walls = (n: number, k: number, v0 = GAP, end = true): [Spot, Back][] => [[[L - GAP - k, v0, k, n], "hi"], [[GAP, v0, k, n], "lo"], ...(end ? [[[L - GAP - k, D - GAP - n, k, n], "hi"], [[GAP, D - GAP - n, k, n], "lo"], [[L - GAP - n, GAP, n, k], "door"], [[GAP, GAP, n, k], "door"], [[L - GAP - n, D - GAP - k, n, k], "window"], [[GAP, D - GAP - k, n, k], "window"]] as [Spot, Back][] : [])];
  const grid = (kind: ItemKind, du: number, dv: number, stepU: number, stepV: number, from: number, to: number, back: Back, skip?: (u: number) => boolean) => {
    const nu = Math.max(0, Math.floor((L - 1.2 - du) / stepU) + 1), nv = Math.max(0, Math.floor((to - from - dv) / stepV) + 1), u0 = (L - (nu - 1) * stepU - du) / 2;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { if (out.length >= MOST) return; const s: Spot = [u0 + i * stepU, from + j * stepV, du, dv]; if (!skip?.(s[0]) && free(s)) put(kind, s, back); }
  };
  const table = (centre: [number, number], small = false) => { for (const [kind, n, k] of (small ? [["smalldining", 1.2, 1.65]] : [["dining", 1.8, 1.75], ["smalldining", 1.2, 1.65]]) as [ItemKind, number, number][]) for (const [cu, cv] of [centre, [L / 2, D / 2], [L * 0.35, D * 0.6], [L * 0.65, D * 0.6]]) for (const t of [[[cu - n / 2, cv - k / 2, n, k], "door"], [[cu - k / 2, cv - n / 2, k, n], "lo"]] as [Spot, Back][]) if (free(t[0], 0.25)) { put(kind, t[0], t[1]); return; } };
  const cabinet = (h: number, most = 2.4) => { for (const n of [most, 1.2]) if (first("cabinet", walls(Math.min(n, D - 2 * GAP), 0.42), { h })) return; };

  if (r.role === "entrance") { if (area > 14) first("reception", [[[GAP, D / 2 - 1.2, 0.8, 2.4], "lo"], [[L - GAP - 0.8, D / 2 - 1.2, 0.8, 2.4], "hi"]]); return out; }
  const kitchenHere = r.category === "kitchen" || /kitchen/i.test(r.name);
  switch (r.category) {
    case "sleeping": {
      const kind: ItemKind = area >= 15 ? "kingbed" : area >= 9.5 ? "doublebed" : "singlebed", n = CATALOG[kind].w, k = CATALOG[kind].d, mid = Math.max(GAP, Math.min(D - GAP - n, D * 0.56 - n / 2));
      const bed = first(kind, [[[GAP, mid, k, n], "lo"], [[L - GAP - k, mid, k, n], "hi"], [[GAP, D - GAP - n, k, n], "lo"], [[L - GAP - k, D - GAP - n, k, n], "hi"], [[L / 2 - n / 2, D - GAP - k, n, k], "window"], [[GAP, D - GAP - k, n, k], "window"], [[L - GAP - n, GAP, n, k], "door"], [[GAP, GAP, n, k], "door"]]);
      if (bed && (bed[1] === "lo" || bed[1] === "hi")) for (const v of [bed[0][1] - 0.5, bed[0][1] + n + 0.05]) { const s: Spot = [bed[1] === "lo" ? GAP : L - GAP - 0.4, v, 0.4, 0.45]; if (free(s)) put("bedside", s, bed[1]); }
      for (const w of [2.2, 1.6, 1.1]) if (first("wardrobe", [[[L - GAP - w, GAP, w, 0.6], "door"], [[GAP, GAP, w, 0.6], "door"], ...walls(w, 0.6)])) break;
      if (area > 14) first("dresser", walls(1.1, 0.45)); break;
    }
    case "living": {
      if (kitchenHere) { const n = Math.min(3, D * 0.45); first("kitchenrun", [[[GAP, GAP, 0.62, n], "lo"], [[L - GAP - 0.62, GAP, 0.62, n], "hi"]]); }
      const corner = area > 26 && L > 4.6, kind: ItemKind = corner ? "cornersofa" : "sofa", n = Math.min(CATALOG[kind].w, Math.max(1.5, D * 0.55)), k = CATALOG[kind].d, v = Math.max(GAP, Math.min(D - GAP - n, (kitchenHere ? D * 0.7 : D * 0.52) - n / 2));
      const sofa = first(kind, [[[GAP, v, k, n], "lo"], [[L - GAP - k, v, k, n], "hi"], [[GAP, D - GAP - n, k, n], "lo"], [[L - GAP - k, D - GAP - n, k, n], "hi"], [[L / 2 - n / 2, D - GAP - k, n, k], "window"]]);
      if (sofa && sofa[1] !== "window") {
        const [u, w] = sofa[0], left = sofa[1] === "lo", q = corner ? 1.0 : 0.6, rug: Spot = [left ? u + q : u + k - q - 1.9, w - 0.1, 1.9, n + 0.2]; if (rug[0] > GAP && rug[0] + 1.9 < L - GAP && rug[1] > GAP && rug[1] + rug[3] < D - GAP) put("rug", rug, "door", { loose: true });
        const cu = left ? u + k + 0.3 : u - 0.9, table: Spot = [cu, w + n / 2 - 0.55, 0.6, 1.1]; if (free(table)) put("coffee", table, left ? "lo" : "hi");
        for (const far of [4.4, 3.6, 3]) { const tv: Spot = [left ? Math.min(L - GAP - 0.42, u + far) : Math.max(GAP, u + k - far - 0.42), w + n / 2 - 0.9, 0.42, 1.8]; if (free(tv)) { put("tv", tv, left ? "hi" : "lo"); break; } }
        const chair: Spot = [left ? u + k + 0.5 : u - 1.35, w - 1.05, 0.85, 0.85]; if (free(chair)) put("armchair", chair, "door");
      }
      if (kitchenHere || (!hasKitchen && area > 24) || area > 34) table([L / 2, D * 0.28]);
      first("plant", [[[L - GAP - 0.5, D - GAP - 0.5, 0.5, 0.5], "hi"], [[GAP, D - GAP - 0.5, 0.5, 0.5], "lo"]]); break;
    }
    case "kitchen": {
      const n = Math.min(5.5, D - 2 * GAP), got = [1, 0.75, 0.55].map((f) => n * f).find((w) => first("kitchenrun", [[[L - GAP - 0.62, D - GAP - w, 0.62, w], "hi"], [[GAP, D - GAP - w, 0.62, w], "lo"], [[L - GAP - 0.62, GAP, 0.62, w], "hi"], [[GAP, GAP, 0.62, w], "lo"]]));
      if (!got) first("kitchenrun", walls(1.8, 0.62));
      first("fridge", walls(0.7, 0.68)); if (area > 10) table([L / 2, D * 0.58], area < 14); break;
    }
    case "wet": {
      if (area > 12) { grid("cubicle", 1, 1.5, 1.05, 9, D - 1.5 - GAP, D - GAP, "window"); for (let k = 0; k < Math.min(8, Math.floor((L - 1.4) / 0.85)); k++) { const s: Spot = [L - GAP - 0.6 - k * 0.85, GAP, 0.6, 0.45]; if (free(s)) put("basin", s, "door"); } break; }
      first("wc", [[[GAP, D - GAP - 0.66, 0.42, 0.66], "window"], [[L - GAP - 0.42, D - GAP - 0.66, 0.42, 0.66], "window"], [[GAP, D / 2 - 0.21, 0.66, 0.42], "lo"], [[L - GAP - 0.66, D / 2 - 0.21, 0.66, 0.42], "hi"], [[GAP, D - GAP - 0.42, 0.66, 0.42], "lo"], [[L - GAP - 0.66, D - GAP - 0.42, 0.66, 0.42], "hi"]]);
      if (area > 6.5) first("bath", walls(1.7, 0.75)); if (area > 3.4) first("shower", [[[L - GAP - 0.93, D - GAP - 0.93, 0.93, 0.93], "hi"], [[GAP, D - GAP - 0.93, 0.93, 0.93], "lo"], [[L - GAP - 0.93, GAP, 0.93, 0.93], "hi"], [[GAP, GAP, 0.93, 0.93], "lo"]]);
      first("basin", [[[L / 2 - 0.3, D - GAP - 0.45, 0.6, 0.45], "window"], ...walls(0.6, 0.45, D / 2 - 0.3), ...walls(0.42, 0.3)]); break;
    }
    case "work":
      if (/meet|board|confer/i.test(r.name)) { for (const n of [Math.min(L - 1.2, 4.8), 2.4]) { const s: Spot = [(L - n) / 2, D / 2 - 1.05, n, 2.1]; if (n > 1.4 && free(s)) { put("meeting", s, "door"); break; } } }
      else if (area < 24) { first("desk", [[[L - GAP - 1.3, D - GAP - 1.5, 1.3, 1.5], "hi"], [[GAP, D - GAP - 1.5, 1.3, 1.5], "lo"], [[L / 2 - 0.75, D - GAP - 1.3, 1.5, 1.3], "window"], ...walls(1.5, 1.3)]); first("bookcase", walls(1.2, 0.35)); if (area > 10) first("armchair", [[[GAP, GAP, 0.85, 0.85], "door"], [[L - GAP - 0.85, GAP, 0.85, 0.85], "door"]]); }
      else grid("workstation", 2.6, 2.6, 3.5, 3.6, 1.3, D - 0.3, "door"); break;
    case "teaching":
      if (/librar/i.test(r.name)) { grid("shelf", 0.6, 2.4, 1.9, 3.4, 1.4, D - 0.5, "lo"); break; }
      { const d = first("lectern", [[[GAP, D / 2 - 0.8, 0.6, 1.6], "lo"], [[L - GAP - 0.6, D / 2 - 0.8, 0.6, 1.6], "hi"]]); grid("schooldesk", 0.95, 1.2, 1.5, 1.75, 1.3, D - 0.4, d?.[1] ?? "lo", (u) => (d ? (d[1] === "lo" ? u < 1.7 : u > L - 2.7) : false)); } break;
    case "care":
      if (/wait/i.test(r.name)) grid("chair", 0.5, 0.5, 0.75, 1.7, 1.6, D - 0.3, "window"); else { first("couch", [[[L - GAP - 0.75, D - GAP - 1.95, 0.75, 1.95], "window"], [[GAP, D - GAP - 1.95, 0.75, 1.95], "window"]], { air: 0.15 }); first("desk", walls(1.5, 1.3)); first("basin", walls(0.6, 0.45)); } break;
    case "assembly":
      if (/stor|warehouse|rack/i.test(r.name)) grid("racking", 1.2, 6, 4, 8.5, 2, D - 1.5, "lo"); else if (/restaurant|dining|cafe|canteen/i.test(r.name)) grid("cafetable", 1.7, 1.7, 2.5, 2.5, 1.4, D - 0.5, "door");
      else { const step = Math.max(1, Math.sqrt(area / 130)); grid("chair", 0.5, 0.5, 0.62 * step, 1.05 * step, 1.6, D - 2.2, "door", (u) => Math.abs(u + 0.25 - L / 2) <= 0.8); } break;
    case "retail": grid("shelf", 0.6, 2.4, 2.3, 3.6, 1.7, D - 1.2, "lo"); break;
    case "storage": case "service": if (/load|plant/i.test(r.name)) break; if (/laundry|utility/i.test(r.name)) first("washer", walls(0.6, 0.6)); cabinet(1.9); break;
    case "flexible": if (area < 40) { cabinet(1.6, 2); if (/gym/i.test(r.name)) break; table([L / 2, D / 2], true); } break;
  }
  return out;
}

/** a runs along the back of the piece, b from back to front, z up. */
interface Part { a: number; b: number; z: number; w: number; d: number; h: number; kind: FurnitureKind; color?: string; shape?: PartShape }
const WOOD = "#a97b50", DARKWOOD = "#6e4a31";
/** Builds a piece out of simple solids. They always stay inside the size of the piece. */
export function parts(i: Item): Piece[] {
  const { w, d, h } = i, tint = COLORS[i.color], P: Part[] = [];
  const add = (a: number, b: number, z: number, pw: number, pd: number, ph: number, kind: FurnitureKind, color?: string, shape?: PartShape) => { if (pw > 0.004 && pd > 0.004 && ph > 0.001) P.push({ a, b, z, w: pw, d: pd, h: ph, kind, ...(color ? { color } : {}), ...(shape ? { shape } : {}) }); };
  const legs = (a: number, b: number, lw: number, ld: number, top: number, t = 0.05, kind: FurnitureKind = "wood", color = DARKWOOD) => { for (const x of [a, a + lw - t]) for (const y of [b, b + ld - t]) add(x, y, 0, t, t, top, kind, color); };
  const chair = (a: number, b: number, back: "n" | "s" | "e" | "w", color: string) => { const s = 0.42; legs(a + 0.02, b + 0.02, s - 0.04, s - 0.04, 0.42, 0.035); add(a, b, 0.42, s, s, 0.05, "fabric", color, "round"); const t = 0.05; if (back === "n") add(a, b, 0.47, s, t, 0.38, "fabric", color); if (back === "s") add(a, b + s - t, 0.47, s, t, 0.38, "fabric", color); if (back === "w") add(a, b, 0.47, t, s, 0.38, "fabric", color); if (back === "e") add(a + s - t, b, 0.47, t, s, 0.38, "fabric", color); };
  const seats = (n: number, from: number, to: number, color: string) => { for (let k = 0; k < n; k++) { const a = from + ((k + 0.5) * (to - from)) / n - 0.21; chair(a, 0, "n", color); chair(a, d - 0.42, "s", color); } };
  switch (i.kind) {
    case "sofa": case "armchair": case "cornersofa": {
      const arm = Math.min(0.2, w * 0.18), deep = i.kind === "cornersofa" ? Math.min(0.95, d) : d, n = i.kind === "armchair" ? 1 : w > 1.9 ? 3 : 2, seat = (w - 2 * arm) / n;
      add(0, 0, 0.1, w, deep, 0.2, "fabric", tint, "round"); add(0, 0, 0.1, w, 0.24, h - 0.12, "fabric", tint, "round"); add(0, 0, 0.1, arm, deep, 0.5, "fabric", tint, "round");
      if (i.kind === "cornersofa") { add(w - 0.95, 0, 0.1, 0.95, d, 0.2, "fabric", tint, "round"); add(w - 0.22, 0, 0.1, 0.22, d, h - 0.12, "fabric", tint, "round"); add(w - 0.93, deep, 0.3, 0.7, d - deep - 0.02, 0.15, "soft", tint, "round"); } else add(w - arm, 0, 0.1, arm, deep, 0.5, "fabric", tint, "round");
      for (let k = 0; k < n; k++) { add(arm + k * seat + 0.01, 0.2, 0.3, seat - 0.02, deep - 0.22, 0.16, "soft", tint, "round"); add(arm + k * seat + 0.03, 0.18, 0.44, seat - 0.06, 0.16, Math.max(0.1, h - 0.48), "soft", tint, "round"); }
      legs(0.05, 0.05, w - 0.1, deep - 0.1, 0.1, 0.05); break;
    }
    case "coffee": add(0, 0, h - 0.05, w, d, 0.05, "wood", tint, "round"); legs(0.06, 0.06, w - 0.12, d - 0.12, h - 0.05, 0.04, "metal", "#26282a"); add(w * 0.6, d * 0.3, h, 0.22, 0.16, 0.0, "white"); break;
    case "tv": add(0, 0, 0.12, w, d, 0.36, "wood", tint); add(0.05, d - 0.02, 0.15, w / 2 - 0.07, 0.02, 0.3, "wood", "#8a6446"); add(w / 2 + 0.02, d - 0.02, 0.15, w / 2 - 0.07, 0.02, 0.3, "wood", "#8a6446"); add(w * 0.1, 0.06, 0.56, w * 0.8, 0.05, Math.max(0.3, h - 0.56), "dark", "#15171a"); add(w * 0.4, 0.05, 0.48, w * 0.2, 0.2, 0.08, "dark"); break;
    case "bookcase": case "shelf": {
      const n = Math.max(2, Math.round(h / 0.38)), t = 0.03; add(0, 0, 0, t, d, h, "wood", tint); add(w - t, 0, 0, t, d, h, "wood", tint); add(0, 0, 0, w, 0.02, h, "wood", tint);
      const books = ["#8b3a2e", "#2f4a5e", "#c9a14a", "#5c6b4e", "#d9d2c3"]; for (let k = 0; k <= n; k++) { const z = (k * (h - t)) / n; add(0, 0, z, w, d, t, "wood", tint); if (k < n) for (let q = 0; q < 4; q++) if ((k * 3 + q) % 5 !== 4) add(0.06 + q * ((w - 0.12) / 4), 0.04, z + t, (w - 0.12) / 4 - 0.05, d * 0.65, ((h - t) / n) * (0.55 + ((k + q) % 3) * 0.1), "paint", books[(k + q * 2) % 5]); } break;
    }
    case "rug": add(0, 0, 0.002, w, d, h, "rug", tint); add(0.12, 0.12, 0.002 + h, w - 0.24, d - 0.24, 0.003, "rug", "#f3ece0"); add(0.17, 0.17, 0.005 + h, w - 0.34, d - 0.34, 0.003, "rug", tint); break;
    case "lamp": add(w / 2 - 0.14, d / 2 - 0.14, 0, 0.28, 0.28, 0.03, "metal", tint, "cyl"); add(w / 2 - 0.015, d / 2 - 0.015, 0.03, 0.03, 0.03, h - 0.33, "metal", tint, "cyl"); add(0, 0, h - 0.3, w, d, 0.3, "soft", "#f6ead2", "cyl"); break;
    case "plant": add(w * 0.2, d * 0.2, 0, w * 0.6, d * 0.6, h * 0.28, "paint", "#d8cbb8", "cyl"); add(w / 2 - 0.02, d / 2 - 0.02, h * 0.28, 0.04, 0.04, h * 0.35, "wood", "#6b4c31", "cyl"); add(0, 0, h * 0.45, w, d, h * 0.4, "leaf", tint, "ball"); add(w * 0.15, d * 0.1, h * 0.65, w * 0.7, d * 0.7, h * 0.35, "leaf", "#6f8f55", "ball"); break;
    case "doublebed": case "kingbed": case "singlebed": {
      add(0, 0, 0, w, 0.08, h, "wood", DARKWOOD, "round"); add(0, 0.08, 0.08, w, d - 0.08, 0.2, "wood", DARKWOOD); add(0.03, 0.1, 0.28, w - 0.06, d - 0.13, 0.22, "white", "#f7f4ee", "round"); add(0.01, 0.75, 0.32, w - 0.02, d - 0.76, 0.24, "soft", tint, "round"); add(0.01, 0.62, 0.36, w - 0.02, 0.22, 0.22, "soft", "#f3eee4", "round");
      const n = w > 1.3 ? 2 : 1, pw = (w - 0.12) / n; for (let k = 0; k < n; k++) add(0.06 + k * pw + 0.03, 0.12, 0.48, pw - 0.06, 0.4, 0.14, "white", "#ffffff", "round"); break;
    }
    case "bedside": add(0, 0, 0.08, w, d, h - 0.08, "wood", tint); add(0.03, d - 0.015, h * 0.55, w - 0.06, 0.015, 0.015, "dark"); add(w / 2 - 0.05, d / 2 - 0.05, h, 0.1, 0.1, 0.16, "paint", "#d8cbb8", "cyl"); add(w / 2 - 0.11, d / 2 - 0.11, h + 0.16, 0.22, 0.22, 0.16, "soft", "#f6ead2", "cyl"); break;
    case "wardrobe": case "cabinet": { const n = Math.max(2, Math.round(w / 0.55)), t = w / n; add(0, 0, 0, w, d - 0.02, h, "paint", tint); for (let k = 0; k < n; k++) { add(k * t + 0.006, d - 0.02, 0.06, t - 0.012, 0.018, h - 0.08, "paint", tint); add(k % 2 ? k * t + 0.04 : (k + 1) * t - 0.055, d - 0.004, h * 0.42, 0.015, 0.004, 0.25, "metal", "#4b4d4f"); } break; }
    case "dresser": add(0, 0, 0.7, w, d, 0.04, "wood", tint); add(0, 0, 0.55, w, d - 0.02, 0.15, "wood", tint); legs(0.02, 0.02, w - 0.04, d - 0.04, 0.55, 0.04); add(w * 0.25, 0.02, 0.78, w * 0.5, 0.03, Math.max(0.2, h - 0.78), "mirror", undefined, "round"); break;
    case "cot": add(0, 0, 0.25, w, d, 0.05, "paint", tint); add(0.04, 0.04, 0.3, w - 0.08, d - 0.08, 0.1, "white", "#ffffff", "round"); for (const b of [0, d - 0.03]) { add(0, b, h - 0.04, w, 0.03, 0.04, "paint", tint); for (let k = 0; k <= 12; k++) add((k * (w - 0.02)) / 12, b, 0.25, 0.02, 0.03, h - 0.27, "paint", tint); } for (const a of [0, w - 0.04]) add(a, 0, 0, 0.04, d, h, "paint", tint); break;
    case "dining": case "smalldining": case "meeting": { const n = Math.max(1, Math.floor(w / 0.6)), top = 0.74; add(0, 0.36, top - 0.045, w, d - 0.72, 0.045, "wood", tint, "round"); legs(0.08, 0.44, w - 0.16, d - 0.88, top - 0.045, 0.07, "wood", tint); seats(n, 0.05, w - 0.05, i.kind === "meeting" ? "#2f3336" : "#d9cdb8"); if (i.kind !== "meeting") add(w / 2 - 0.13, d / 2 - 0.13, top, 0.26, 0.26, 0.07, "paint", "#7d8f6a", "cyl"); break; }
    case "roundtable": case "cafetable": { const s = Math.min(w, d) * 0.56; add(w / 2 - s / 2, d / 2 - s / 2, 0.7, s, s, 0.04, "wood", tint, "cyl"); add(w / 2 - 0.05, d / 2 - 0.05, 0.03, 0.1, 0.1, 0.67, "metal", "#26282a", "cyl"); add(w / 2 - 0.22, d / 2 - 0.22, 0, 0.44, 0.44, 0.03, "metal", "#26282a", "cyl"); chair(w / 2 - 0.21, 0, "n", "#d9cdb8"); chair(w / 2 - 0.21, d - 0.42, "s", "#d9cdb8"); chair(0, d / 2 - 0.21, "w", "#d9cdb8"); chair(w - 0.42, d / 2 - 0.21, "e", "#d9cdb8"); break; }
    case "kitchenrun": {
      const n = Math.max(2, Math.round(w / 0.6)), t = w / n; add(0, 0, 0.1, w, d - 0.03, 0.76, "paint", tint); add(0, 0, 0, w, d - 0.08, 0.1, "dark"); add(0, 0, 0.86, w, d, 0.04, "white", "#d9d6cf");
      for (let k = 0; k < n; k++) { add(k * t + 0.006, d - 0.03, 0.12, t - 0.012, 0.02, 0.72, "paint", tint); add(k * t + t * 0.2, d - 0.01, 0.78, t * 0.6, 0.01, 0.015, "metal", "#4b4d4f"); }
      add(w * 0.24, d * 0.2, 0.9, Math.min(0.55, w * 0.25), d * 0.6, 0.006, "metal", "#8d9296"); add(w * 0.24 + 0.2, 0.06, 0.9, 0.03, 0.03, 0.28, "metal", "#b9bdc0", "cyl"); add(w * 0.62, d * 0.15, 0.9, Math.min(0.6, w * 0.28), d * 0.7, 0.008, "dark", "#111315");
      if (h > 1.6) { const u = Math.min(0.35, d); for (let k = 0; k < n; k++) if (Math.abs((k + 0.5) * t - w * 0.72) > t * 0.6) add(k * t + 0.006, 0, 1.42, t - 0.012, u, h - 1.42, "paint", tint); add(w * 0.62 + 0.05, 0, 1.6, Math.min(0.5, w * 0.24), u, h - 1.6, "metal", "#9a9fa3"); } break;
    }
    case "island": add(0.05, 0.05, 0.08, w - 0.1, d - 0.3, h - 0.12, "paint", tint); add(0, 0, h - 0.04, w, d, 0.04, "white", "#e9e6df"); add(0.1, 0.1, 0, w - 0.2, d - 0.4, 0.08, "dark"); break;
    case "fridge": case "washer": add(0, 0, 0.02, w, d - 0.03, h - 0.02, "metal", tint); add(0.01, d - 0.03, 0.05, w - 0.02, 0.025, (i.kind === "fridge" ? 0.35 : 0.6) * h, "metal", tint); if (i.kind === "fridge") add(0.01, d - 0.03, h * 0.4, w - 0.02, 0.025, h * 0.58, "metal", tint); else add(w * 0.2, d - 0.005, h * 0.25, w * 0.6, 0.004, h * 0.45, "dark", "#1d2124", "round"); break;
    case "wc": add(w * 0.05, 0, 0.4, w * 0.9, d * 0.26, 0.38, "white", "#fbfaf7", "round"); add(w * 0.2, d * 0.15, 0, w * 0.6, d * 0.6, 0.36, "white", "#fbfaf7", "round"); add(0, d * 0.25, 0.34, w, d * 0.75, 0.08, "white", "#fbfaf7", "cyl"); break;
    case "basin": add(0, 0, 0.45, w, d - 0.02, 0.33, "wood", WOOD); add(0, 0, 0.78, w, d, 0.07, "white", "#fbfaf7", "round"); add(w * 0.18, d * 0.25, 0.845, w * 0.64, d * 0.55, 0.008, "paint", "#cfd5d6", "cyl"); add(w / 2 - 0.015, 0.05, 0.85, 0.03, 0.03, 0.16, "metal", "#b9bdc0", "cyl"); if (h > 1.3) add(0.04, 0, 1.1, w - 0.08, 0.02, h - 1.1, "mirror"); break;
    case "shower": add(0, 0, 0, w, d, 0.05, "white", "#f1f0ec"); add(0, d - 0.012, 0.05, w, 0.012, h - 0.05, "mirror"); add(w - 0.012, 0, 0.05, 0.012, d, h - 0.05, "mirror"); add(w / 2 - 0.012, 0.03, 0.9, 0.024, 0.024, h - 1, "metal", "#8d9296", "cyl"); add(w / 2 - 0.12, 0.03, h - 0.1, 0.24, 0.24, 0.02, "metal", "#8d9296", "cyl"); break;
    case "bath": add(0, 0, 0, w, d, h * 0.75, "white", "#fbfaf7", "round"); for (const [a, b, p, q] of [[0, 0, w, 0.07], [0, d - 0.07, w, 0.07], [0, 0, 0.1, d], [w - 0.1, 0, 0.1, d]]) add(a, b, h * 0.7, p, q, h * 0.3, "white", "#fbfaf7"); add(0.1, 0.07, h * 0.75, w - 0.2, d - 0.14, 0.01, "paint", "#c7dbe2"); break;
    case "cubicle": add(0, 0, 0.1, 0.03, d, h - 0.1, "paint", tint); add(w - 0.03, 0, 0.1, 0.03, d, h - 0.1, "paint", tint); add(0.03, d - 0.03, 0.1, 0.12, 0.03, h - 0.1, "paint", tint); add(w - 0.15, d - 0.03, 0.1, 0.12, 0.03, h - 0.1, "paint", tint); add(w / 2 - 0.2, 0.02, 0, 0.4, 0.62, 0.42, "white", "#fbfaf7", "round"); break;
    case "desk": add(0, 0, 0.7, w, Math.min(0.7, d), 0.035, "wood", tint); legs(0.03, 0.03, w - 0.06, Math.min(0.7, d) - 0.06, 0.7, 0.045, "metal", "#26282a"); add(w / 2 - 0.28, 0.1, 0.83, 0.56, 0.03, 0.34 * Math.min(1, h), "dark", "#15171a"); add(w / 2 - 0.05, 0.1, 0.735, 0.1, 0.12, 0.1, "dark"); if (d > 1.1) chair(w / 2 - 0.21, d - 0.42, "s", "#3f4346"); break;
    case "workstation": add(0, d / 2 - 0.75, 0.7, w, 1.5, 0.035, "paint", tint); legs(0.05, d / 2 - 0.7, w - 0.1, 1.4, 0.7, 0.05, "metal", "#4b4d4f"); add(0, d / 2 - 0.015, 0.735, w, 0.03, 0.36, "fabric", "#8c9b7f"); for (const k of [0.25, 0.75]) { add(w * k - 0.26, d / 2 - 0.24, 0.82, 0.52, 0.03, 0.27, "dark", "#15171a"); add(w * k - 0.26, d / 2 + 0.21, 0.82, 0.52, 0.03, 0.27, "dark", "#15171a"); chair(w * k - 0.21, 0.02, "n", "#3f4346"); chair(w * k - 0.21, d - 0.44, "s", "#3f4346"); } break;
    case "reception": add(0, d - 0.25, 0, w, 0.25, h, "wood", tint); add(0, 0.1, 0.7, w, d - 0.35, 0.04, "white", "#e9e6df"); add(0, 0.1, 0, 0.05, d - 0.35, 0.7, "wood", tint); add(w - 0.05, 0.1, 0, 0.05, d - 0.35, 0.7, "wood", tint); break;
    case "schooldesk": add(0, 0, 0.68, w, d * 0.48, 0.03, "wood", tint); legs(0.03, 0.03, w - 0.06, d * 0.48 - 0.06, 0.68, 0.035, "metal", "#4b4d4f"); for (const k of [0.25, 0.75]) chair(w * k - 0.21, d - 0.42, "s", "#4a6782"); break;
    case "chair": { const k = Math.min(w, d) / 0.42; if (k >= 1) chair((w - 0.42) / 2, (d - 0.42) / 2, "n", tint); else add(0, 0, 0, w, d, h * 0.5, "fabric", tint, "round"); break; }
    case "racking": for (let k = 0; k <= Math.round(w / 2); k++) for (const b of [0, d - 0.08]) add(Math.min(w - 0.08, (k * w) / Math.round(w / 2)), b, 0, 0.08, 0.08, h, "metal", tint); for (const z of [0.15, h * 0.37, h * 0.7]) { add(0, 0, z, w, d, 0.1, "metal", "#4a6782"); for (let k = 0; k < Math.floor(w / 1.4); k++) if ((k + Math.round(z * 3)) % 4) add(0.15 + k * 1.4, 0.1, z + 0.1, 1.1, d - 0.2, h * 0.22, "wood", "#c49a6a"); } break;
    case "couch": add(0, 0.05, 0.5, w, d - 0.05, 0.14, "fabric", tint, "round"); add(0.05, 0.08, 0.64, w - 0.1, 0.35, 0.1, "white", "#ffffff", "round"); legs(0.04, 0.1, w - 0.08, d - 0.2, 0.5, 0.05, "metal", "#b9bdc0"); break;
    case "lectern": add(0, 0, h - 0.04, w, d, 0.04, "wood", tint); add(0, 0, 0, 0.04, d, h - 0.04, "wood", tint); add(w - 0.04, 0, 0, 0.04, d, h - 0.04, "wood", tint); add(0, d - 0.03, 0.2, w, 0.03, h - 0.24, "wood", tint); break;
  }
  const f = footprint(i), x1 = f.x + f.w, y1 = f.y + f.d;
  return P.map((p) => {
    const box = i.rot === 0 ? { x: f.x + p.a, y: f.y + p.b, w: p.w, d: p.d } : i.rot === 180 ? { x: x1 - p.a - p.w, y: y1 - p.b - p.d, w: p.w, d: p.d } : i.rot === 90 ? { x: x1 - p.b - p.d, y: f.y + p.a, w: p.d, d: p.w } : { x: f.x + p.b, y: y1 - p.a - p.w, w: p.d, d: p.w };
    return { ...box, z: p.z, h: p.h, kind: p.kind, room: i.roomId, item: i.id, ...(p.color ? { color: p.color } : {}), ...(p.shape ? { shape: p.shape } : {}) };
  });
}
