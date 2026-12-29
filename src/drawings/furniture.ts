// Places ordinary furniture in each room, so plans and the 3D view show how the
// rooms could be lived in. Nothing is saved: it is worked out from the rooms and
// doors each time. It is only a suggestion and is not part of any check.
import { isHorizontal, openingSegment, type ModelIndex } from "@/model/geometry";
import type { BuildingModel, Level, Room } from "@/model/schema";

export type FurnitureKind = "wood" | "fabric" | "soft" | "white" | "rug" | "dark";
/** x east, y south, z above the floor, all in metres. */
export interface Piece { x: number; y: number; w: number; d: number; z: number; h: number; kind: FurnitureKind; room: string }
type Rect = { x: number; y: number; w: number; d: number };
/** u runs along the wall with the door, v runs from that wall towards the window. */
type Spot = [u: number, v: number, du: number, dv: number];

const GAP = 0.18, MOST = 420;
const hit = (a: Rect, b: Rect) => a.x < b.x + b.w - 0.01 && b.x < a.x + a.w - 0.01 && a.y < b.y + b.d - 0.01 && b.y < a.y + a.d - 0.01;

/** Floor that must stay clear in front of doors and open passages. */
function doorZones(m: BuildingModel, ix: ModelIndex, level: Level): Map<string, Rect[]> {
  const out = new Map<string, Rect[]>();
  for (const o of m.openings) {
    if (o.levelId !== level.id || o.kind === "window") continue;
    const g = openingSegment(m, ix, o); if (!g) continue;
    const reach = o.kind === "passage" ? 0.7 : 1;
    const zone = isHorizontal(g) ? { x: g.x1, y: g.y1 - reach, w: g.x2 - g.x1, d: reach * 2 } : { x: g.x1 - reach, y: g.y1, w: reach * 2, d: g.y2 - g.y1 };
    for (const id of [o.roomId, o.other]) out.set(id, [...(out.get(id) ?? []), zone]);
  }
  return out;
}

export function furnish(m: BuildingModel, ix: ModelIndex, level: Level): Piece[] {
  const zones = doorZones(m, ix, level), all: Piece[] = [], rooms = ix.byLevel.get(level.id) ?? [];
  const hasKitchen = rooms.some((r) => r.category === "kitchen");
  for (const r of rooms) if (["room", "entrance"].includes(r.role)) all.push(...furnishRoom(r, zones.get(r.id) ?? [], hasKitchen));
  return all;
}

function furnishRoom(r: Room, clear: Rect[], hasKitchen: boolean): Piece[] {
  const side = r.strip === "W" || r.strip === "E" || r.strip === "block", L = side ? r.d : r.w, D = side ? r.w : r.d, area = L * D;
  const flip = r.strip.startsWith("N") || r.strip === "W";
  const place = ([u, v, du, dv]: Spot): Rect => { const q = flip ? D - v - dv : v; return side ? { x: r.x + q, y: r.y + u, w: dv, d: du } : { x: r.x + u, y: r.y + q, w: du, d: dv }; };
  const out: Piece[] = [], taken: Rect[] = [];
  const inside = ([u, v, du, dv]: Spot) => u >= GAP - 0.02 && v >= GAP - 0.02 && u + du <= L - GAP + 0.02 && v + dv <= D - GAP + 0.02;
  const put = (s: Spot, h: number, kind: FurnitureKind, z = 0) => {
    const p = place(s), [u, v, du, dv] = s;
    // Chairs and fittings that would stick through a wall or block a door are left out.
    if (u < 0 || v < 0 || u + du > L || v + dv > D || clear.some((c) => hit(c, p))) return;
    out.push({ ...p, z, h, kind, room: r.id });
  };
  /** Uses the first spot that is free, and keeps it free from then on. */
  const fit = (spots: Spot[], air = 0): number => {
    const i = spots.findIndex((s) => { if (!inside(s)) return false; const p = place(s); return !clear.some((c) => hit(c, p)) && !taken.some((t) => hit(t, p)); });
    if (i >= 0) { const [u, v, du, dv] = spots[i]; taken.push(place([u - air, v - air, du + 2 * air, dv + 2 * air])); }
    return i;
  };
  const grid = (du: number, dv: number, stepU: number, stepV: number, from: number, to: number, each: (u: number, v: number) => void) => {
    const nu = Math.max(0, Math.floor((L - 1.2 - du) / stepU) + 1), nv = Math.max(0, Math.floor((to - from - dv) / stepV) + 1), u0 = (L - (nu - 1) * stepU - du) / 2;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { if (out.length > MOST) return; const s: Spot = [u0 + i * stepU, from + j * stepV, du, dv]; if (fit([s]) >= 0) each(s[0], s[1]); }
  };
  const table = (options: Spot[], seats = true) => {
    const i = fit(options, 0.5); if (i < 0) return;
    const [u, v, du, dv] = options[i]; put([u, v, du, dv], 0.74, "wood");
    if (!seats) return;
    if (du >= dv) for (let k = 0, n = Math.max(1, Math.floor(du / 0.65)); k < n; k++) for (const q of [v - 0.42, v + dv + 0.02]) put([u + ((k + 0.5) * du) / n - 0.2, q, 0.4, 0.4], 0.46, "fabric");
    else for (let k = 0, n = Math.max(1, Math.floor(dv / 0.65)); k < n; k++) for (const q of [u - 0.42, u + du + 0.02]) put([q, v + ((k + 0.5) * dv) / n - 0.2, 0.4, 0.4], 0.46, "fabric");
  };
  /** Low shelves or cupboards along whichever side walls are free. */
  const cupboards = (depth: number, h: number, kind: FurnitureKind, most = 9) => {
    const run = Math.min(most, D - 2 * GAP);
    for (const s of [run, run * 0.6]) { const i = fit([[L - GAP - depth, D - GAP - s, depth, s], [GAP, D - GAP - s, depth, s]]); if (i >= 0) { put(i ? [GAP, D - GAP - s, depth, s] : [L - GAP - depth, D - GAP - s, depth, s], h, kind); return true; } }
    return false;
  };
  const desk = () => {
    const spots: Spot[] = [[L - GAP - 0.7, D - GAP - 1.6, 0.7, 1.5], [GAP, D - GAP - 1.6, 0.7, 1.5], [L / 2 - 0.75, D - GAP - 0.7, 1.5, 0.7]], i = fit(spots, 0.1); if (i < 0) return;
    const [u, v] = spots[i]; put(spots[i], 0.74, "wood"); put(i === 0 ? [u - 0.55, v + 0.5, 0.5, 0.5] : i === 1 ? [u + 0.75, v + 0.5, 0.5, 0.5] : [u + 0.5, v - 0.55, 0.5, 0.5], 0.48, "dark");
  };

  if (r.role === "entrance") { if (area > 14) { const s: Spot[] = [[GAP, D / 2 - 1.2, 0.8, 2.4], [L - GAP - 0.8, D / 2 - 1.2, 0.8, 2.4]], i = fit(s); if (i >= 0) put(s[i], 1.05, "wood"); } return out; }
  const kitchenHere = r.category === "kitchen" || /kitchen/i.test(r.name);
  switch (r.category) {
    case "sleeping": {
      const wide = area >= 9.5 ? 1.6 : 0.95, v = Math.max(GAP, Math.min(D - GAP - wide - 0.45, D * 0.56 - wide / 2));
      const beds: Spot[] = [[GAP, v, 2.05, wide], [L - GAP - 2.05, v, 2.05, wide], [GAP, D - GAP - wide, 2.05, wide], [L - GAP - 2.05, D - GAP - wide, 2.05, wide], [L / 2 - wide / 2, GAP, wide, 2.05]], i = fit(beds);
      if (i >= 0) {
        const [u, w, du, dv] = beds[i], left = i === 0 || i === 2;
        put(beds[i], 0.48, "soft");
        if (i < 4) {
          for (let k = 0, n = wide > 1 ? 2 : 1; k < n; k++) put([left ? u + 0.08 : u + du - 0.48, w + 0.1 + k * (dv / n), 0.4, dv / n - 0.2], 0.12, "white", 0.48);
          put([left ? u + 0.75 : u, w, du - 0.75, dv], 0.05, "fabric", 0.48);
          for (const q of [w - 0.45, w + dv + 0.05]) { const s: Spot = [left ? GAP : L - GAP - 0.4, q, 0.4, 0.4]; if (fit([s]) >= 0) put(s, 0.5, "wood"); }
        } else for (let k = 0; k < (wide > 1 ? 2 : 1); k++) put([u + 0.1 + k * 0.75, w + 0.08, 0.65, 0.4], 0.12, "white", 0.48);
      }
      const robes: Spot[] = [2.2, 1.6, 1.1].flatMap((n): Spot[] => [[L - GAP - n, GAP, n, 0.6], [GAP, GAP, n, 0.6], [L - GAP - 0.6, GAP, 0.6, n]]), j = fit(robes); if (j >= 0) put(robes[j], 2.1, "wood");
      break;
    }
    case "living": {
      if (kitchenHere) { const c: Spot[] = [[GAP, GAP, 0.6, Math.min(3, D * 0.45)], [L - GAP - 0.6, GAP, 0.6, Math.min(3, D * 0.45)]], i = fit(c, 0.35); if (i >= 0) put(c[i], 0.9, "white"); }
      const long = Math.min(2.3, D * 0.5), base = kitchenHere ? D * 0.7 : D * 0.52, v = Math.max(GAP, Math.min(D - GAP - long, base - long / 2));
      const sofas: Spot[] = [[GAP, v, 0.95, long], [L - GAP - 0.95, v, 0.95, long], [GAP, D - GAP - long, 0.95, long], [L - GAP - 0.95, D - GAP - long, 0.95, long]], i = fit(sofas);
      if (i >= 0) {
        const [u, w] = sofas[i], left = i % 2 === 0, dir = left ? 1 : -1, back = left ? u : u + 0.73;
        const rug: Spot = [left ? u + 0.6 : u - 1.45, w - 0.1, 1.8, long + 0.2]; if (inside(rug)) put(rug, 0.02, "rug");
        put(sofas[i], 0.42, "fabric"); put([back, w, 0.22, long], 0.38, "fabric", 0.42);
        const coffee: Spot = [left ? u + 1.35 : u - 0.95, w + long / 2 - 0.5, 0.55, 1]; if (fit([coffee]) >= 0) put(coffee, 0.38, "wood");
        const tv: Spot = [left ? Math.min(L - GAP - 0.4, u + 4.2) : Math.max(GAP, u - 3.65), w + long / 2 - 0.8, 0.4, 1.6]; if (fit([tv]) >= 0) put(tv, 0.45, "wood");
        const chair: Spot = [u + dir * 1.5 + (left ? 0 : 0.1), w - 1.05, 0.8, 0.8]; if (fit([chair]) >= 0) { put(chair, 0.42, "fabric"); put([chair[0], chair[1], 0.8, 0.2], 0.35, "fabric", 0.42); }
      }
      if (kitchenHere || (!hasKitchen && area > 24) || area > 34) table([[L / 2 - 0.8, D * 0.26, 1.6, 0.85], [L - 2.6, D / 2 - 0.45, 1.6, 0.85], [L / 2 - 0.45, D / 2 - 0.8, 0.85, 1.6]]);
      break;
    }
    case "kitchen": {
      const run = D - 2 * GAP, c: Spot[] = [[L - GAP - 0.62, GAP, 0.62, run], [GAP, GAP, 0.62, run], [L - GAP - 0.62, D - GAP - run * 0.6, 0.62, run * 0.6]], i = fit(c);
      if (i >= 0) { put(c[i], 0.9, "white"); const [u, v, , dv] = c[i]; put([u + 0.1, v + dv * 0.45, 0.42, 0.55], 0.02, "dark", 0.9); put([u + 0.1, v + dv * 0.78, 0.42, 0.5], 0.02, "wood", 0.9); }
      const shift = i === 1 ? 0.35 : -0.35;
      if (area > 11) table([[L / 2 - 0.9 + shift, D * 0.58 - 0.45, 1.8, 0.9], [L / 2 - 0.6 + shift, D * 0.58 - 0.4, 1.2, 0.8], [L / 2 - 0.45 + shift, D * 0.55 - 0.6, 0.8, 1.2]]);
      break;
    }
    case "wet": {
      if (area > 12) { grid(0.05, 1.5, 1.05, 9, D - 1.5 - GAP, D - GAP, (u, v) => { put([u, v, 0.05, 1.5], 2, "wood"); put([u + 0.33, v + 0.8, 0.4, 0.62], 0.42, "white"); }); const n = Math.floor((L - 1.4) / 0.85); for (let k = 0; k < Math.min(8, n); k++) { const s: Spot = [L - GAP - 0.5 - k * 0.85, GAP, 0.5, 0.42]; if (fit([s]) >= 0) put(s, 0.85, "white"); } break; }
      const wc: Spot[] = [[GAP, D - GAP - 0.68, 0.42, 0.66], [L - GAP - 0.42, D - GAP - 0.68, 0.42, 0.66], [GAP, D / 2 - 0.2, 0.66, 0.42], [L - GAP - 0.66, D / 2 - 0.2, 0.66, 0.42]], i = fit(wc, 0.12); if (i >= 0) put(wc[i], 0.42, "white");
      if (area > 3.4) { const bath: Spot[] = [[L - GAP - 0.95, D - GAP - 0.95, 0.93, 0.93], [GAP, D - GAP - 0.95, 0.93, 0.93], [L - GAP - 0.95, GAP, 0.93, 0.93], [GAP, GAP, 0.93, 0.93]], j = fit(bath); if (j >= 0) put(bath[j], 0.08, "white"); }
      const basin: Spot[] = [[L / 2 - 0.27, D - GAP - 0.45, 0.55, 0.43], [L - GAP - 0.45, D / 2 - 0.27, 0.43, 0.55], [GAP, D / 2 - 0.27, 0.43, 0.55], [L - GAP - 0.55, GAP, 0.55, 0.43], [GAP, GAP, 0.55, 0.43]], k = fit(basin); if (k >= 0) put(basin[k], 0.85, "white");
      break;
    }
    case "work":
      if (/meet|board|confer/i.test(r.name)) { const n = Math.min(L - 2.4, 4.8); if (n > 1) table([[(L - n) / 2, D / 2 - 0.55, n, 1.1]]); }
      else if (area < 24) { desk(); cupboards(0.4, 1.8, "wood", 2); }
      else { grid(1.4, 1.5, 2.3, 3.1, 1.5, D - 0.4, (u, v) => { put([u, v, 1.4, 1.5], 0.74, "wood"); put([u + 0.45, v - 0.55, 0.5, 0.5], 0.48, "dark"); put([u + 0.45, v + 1.55, 0.5, 0.5], 0.48, "dark"); }); }
      break;
    case "teaching": {
      const board: Spot[] = [[GAP, D / 2 - 0.8, 0.6, 1.6], [L - GAP - 0.6, D / 2 - 0.8, 0.6, 1.6]], i = fit(board, 0.8); if (i >= 0) put(board[i], 0.75, "wood");
      if (/librar/i.test(r.name)) grid(0.5, 2.2, 1.9, 3.4, 1.4, D - 0.5, (u, v) => put([u, v, 0.5, 2.2], 1.6, "wood"));
      else grid(0.55, 1.2, 1.5, 1.75, 1.3, D - 0.4, (u, v) => { put([u, v, 0.5, 1.2], 0.72, "wood"); for (const q of [0.12, 0.68]) put([i === 1 ? u - 0.42 : u + 0.55, v + q, 0.38, 0.4], 0.44, "fabric"); });
      break;
    }
    case "care":
      if (/wait/i.test(r.name)) grid(0.55, 0.55, 0.75, 1.7, 1.6, D - 0.3, (u, v) => put([u, v, 0.55, 0.55], 0.45, "fabric"));
      else { const c: Spot[] = [[L - GAP - 0.75, D - GAP - 2, 0.75, 1.95], [GAP, D - GAP - 2, 0.75, 1.95]], i = fit(c, 0.2); if (i >= 0) put(c[i], 0.65, "soft"); desk(); }
      break;
    case "assembly":
      if (/stor|warehouse|rack/i.test(r.name)) grid(1.2, 6, 4, 8.5, 2, D - 1.5, (u, v) => put([u, v, 1.2, 6], 3.2, "wood"));
      else if (/restaurant|dining|cafe|canteen/i.test(r.name)) grid(1.7, 1.7, 2.5, 2.5, 1.4, D - 0.5, (u, v) => { put([u + 0.4, v + 0.4, 0.9, 0.9], 0.74, "wood"); for (const [p, q] of [[0.65, 0], [0.65, 1.3], [0, 0.65], [1.3, 0.65]]) put([u + p, v + q, 0.4, 0.4], 0.46, "fabric"); });
      else { const step = Math.max(1, Math.sqrt(area / 260)); grid(0.5, 0.5, 0.62 * step, 1.05 * step, 1.6, D - 2.2, (u, v) => { if (Math.abs(u + 0.25 - L / 2) > 0.8) put([u, v, 0.5, 0.5], 0.46, "fabric"); }); }
      break;
    case "retail": grid(0.7, 2.4, 2.3, 3.6, 1.7, D - 1.2, (u, v) => put([u, v, 0.7, 2.4], 1.35, "wood")); break;
    case "storage": case "service": if (/load|plant/i.test(r.name)) break; cupboards(0.45, 1.9, "wood"); break;
    case "flexible": if (area < 40) { cupboards(0.4, 1.6, "wood", 2); table([[L / 2 - 0.7, D / 2 - 0.4, 1.4, 0.8]]); } break;
  }
  return out;
}
