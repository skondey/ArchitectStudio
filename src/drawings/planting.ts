// Trees and low planting for the 3D view and the elevations. They are illustration only.
import type { BuildingModel } from "@/model/schema";

export interface Plant { x: number; y: number; r: number; h: number; tree: boolean }
/** Trees and low planting, always in the same places for the same design. */
export function planting(m: BuildingModel): Plant[] {
  const g = m.levels.find((l) => l.index === 0), out: Plant[] = []; if (!g) return out;
  const rooms = m.rooms.filter((r) => r.levelId === g.id), door = rooms.find((r) => r.role === "entrance"), W = Math.max(...m.levels.map((l) => l.width)), D = g.depth;
  let seed = Math.round(W * 131 + D * 17) + 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const blocked = (x: number, y: number, r: number) => (x > -r && x < W + r && y > -r && y < D + r) || m.outside.some((o) => x > o.x - r && x < o.x + o.w + r && y > o.y - r && y < o.y + o.d + (o.kind === "parking" && o.y <= D ? 9 : 0) + r) || (!!door && Math.abs(x - door.x - door.w / 2) < r + 1.6 && y > D);
  for (let i = 0, n = Math.min(34, 9 + Math.round((W + D) / 6)); i < n * 3 && out.length < n; i++) {
    // Mostly behind and beside the building, so the front stays visible.
    const back = rnd() < 0.68, x = -7 + rnd() * (W + 14), y = back ? -4 - rnd() * 9 : D * 0.2 + rnd() * (D * 0.8 + 6), px = back ? x : W + 4 + rnd() * 7, r = 1.3 + rnd() * 1.3;
    if (!blocked(px, y, r) && !out.some((t) => Math.hypot(t.x - px, t.y - y) < t.r + r)) out.push({ x: px, y, r, h: 1.8 + rnd() * 1.6, tree: true });
  }
  for (const r of rooms) if (r.strip === "S" && !r.setback && r.role !== "entrance") for (let x = r.x + 0.5; x < r.x + r.w - 0.3 && out.length < 220; x += 0.65 + rnd() * 0.35) { const s = 0.26 + rnd() * 0.2; if (!m.outside.some((o) => o.y < D + 1.2 && o.y + o.d > D && x > o.x && x < o.x + o.w)) out.push({ x, y: D + 0.55 + rnd() * 0.25, r: s, h: 0, tree: false }); }
  if (m.courtyard) { const c = m.courtyard, r = Math.min(1.6, c.w / 4, c.d / 4); out.push({ x: c.x + c.w * 0.62, y: c.y + c.d * 0.45, r, h: 2, tree: true }); }
  return out;
}
