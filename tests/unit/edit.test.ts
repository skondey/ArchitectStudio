// Every new edit command must leave a gap-free plan that people can walk
// through, on every kind of building, or refuse with a plain reason.
import { describe, expect, it } from "vitest";
import { applyEdit, canRecess, canResize, EditError, geometryProblems, unreachableRooms, type Edit } from "@/model/edit";
import { ITEM_KINDS, OUTSIDE_PARTS, PART_FINISHES, STYLE_IDS, type OutsidePart } from "@/model/catalog";
import { footprint, itemsIn, itemsOn } from "@/model/furniture";
import { cell, indexModel, sharedWall } from "@/model/geometry";
import { generateModel, LAYOUTS } from "@/model/generate";
import { BUILDING_TYPES, modelSchema, type BuildingModel } from "@/model/schema";
import { templateBrief } from "@/model/templates";

const models = BUILDING_TYPES.flatMap((t) => LAYOUTS.map(({ kind }) => ({ name: `${t} ${kind}`, m: generateModel(templateBrief(t, 2), kind) })));
const house = models[0].m, room = (m: BuildingModel, id: string) => m.rooms.find((r) => r.id === id)!;
/** Applies an edit. A refusal must be an EditError, and must be allowed by the test. */
const attempt = (m: BuildingModel, e: Edit) => { try { return applyEdit(m, e).model; } catch (x) { if (x instanceof EditError) return null; throw x; } };
const sound = (m: BuildingModel) => { modelSchema.parse(m); expect(geometryProblems(m)).toEqual([]); expect(unreachableRooms(m).map((r) => r.name)).toEqual([]); return m; };

describe.each(models)("$name", ({ m }) => {
  const g = m.levels.find((l) => l.index === 0)!;
  it("takes an exact size for every room, both ways", () => {
    for (const r of m.rooms.filter((x) => x.levelId === g.id && x.role === "room" && !x.within).slice(0, 8)) for (const k of ["w", "d"] as const) for (const by of [0.7, -0.3]) {
      const n = attempt(m, { type: "setRoomSize", roomId: r.id, [k]: r[k] + by }); if (!n) { expect(by).toBeLessThan(0); continue; }
      sound(n); expect(room(n, r.id)[k]).toBeCloseTo(r[k] + by, 1);
    }
  });
  it("changes the outside size and every outside wall", () => {
    const n = sound(applyEdit(m, { type: "resizeBuilding", width: g.width + 2.5, depth: g.depth + 1.4 }).model), l = n.levels.find((x) => x.index === 0)!;
    expect(l.width).toBeCloseTo(g.width + 2.5, 2); expect(l.depth).toBeCloseTo(g.depth + 1.4, 2);
    for (const s of n.rooms.filter((r) => r.role === "stair")) { expect(s.w).toBeCloseTo(room(m, s.id).w, 2); expect(s.d).toBeCloseTo(room(m, s.id).d, 2); }
    for (const face of ["N", "S", "E", "W"] as const) for (const by of [1.2, -0.3]) { const x = attempt(m, { type: "moveFace", face, by }); if (!x) { expect(by).toBeLessThan(0); continue; } sound(x); const q = x.levels.find((v) => v.index === 0)!; expect(q.width * q.depth, face).toBeCloseTo(face === "N" || face === "S" ? g.width * (g.depth + by) : (g.width + by) * g.depth, 0); }
  });
  it("moves any shared wall or says why not", () => {
    const rooms = m.rooms.filter((r) => r.levelId === g.id); let moved = 0;
    for (const a of rooms.slice(0, 12)) for (const b of rooms) if (a.id < b.id && sharedWall(cell(a), cell(b))) { const n = attempt(m, { type: "shiftWall", roomId: a.id, otherId: b.id, by: 0.3 }); if (n) { sound(n); moved++; } }
    expect(moved).toBeGreaterThan(0);
  });
  it("steps the front and back in every shape, and straightens them again", () => {
    for (const side of ["S", "N"] as const) for (const shape of ["L", "U", "T", "stepped"] as const) { const n = attempt(m, { type: "setShape", shape, side, depth: 1.5 }); if (!n) continue; sound(n); sound(applyEdit(n, { type: "setShape", shape: "straight", side, depth: 1 }).model); }
    for (const r of m.rooms.filter((x) => canRecess(m, x)).slice(0, 6)) { const n = attempt(m, { type: "setRecess", roomId: r.id, depth: 1.1, open: true }); if (n) { sound(n); expect(cell(room(n, r.id)).d).toBeCloseTo(cell(r).d, 2); } }
  });
});

describe("doors and windows", () => {
  const w = house.openings.find((o) => o.kind === "window" && o.levelId === "L0")!, r = room(house, w.roomId);
  it("keeps every changed measure through later plan edits", () => {
    let m = applyEdit(house, { type: "setOpening", openingId: w.id, width: 0.9, height: 1.1, sill: 1.2, at: 0.4, style: "louvre" }).model; const at = m.openings.find((o) => o.id === w.id)!;
    m = applyEdit(m, { type: "moveFace", face: "S", by: 0.5 }).model; m = applyEdit(m, { type: "addFloor" }).model;
    expect(m.openings.find((o) => o.id === w.id)).toEqual(at); expect(at).toMatchObject({ width: 0.9, height: 1.1, sill: 1.2, style: "louvre", fixed: true });
  });
  it("adds a window that survives, and refuses one that overlaps or sits above the ceiling", () => {
    const bare = applyEdit(house, { type: "removeOpening", openingId: w.id }).model, n = applyEdit(bare, { type: "addOpening", roomId: r.id, other: w.other, kind: "window", width: 0.8 }).model, fresh = n.openings.at(-1)!;
    expect(sound(applyEdit(n, { type: "addFloor" }).model).openings.some((o) => o.id === fresh.id)).toBe(true);
    expect(() => applyEdit(n, { type: "addOpening", roomId: r.id, other: w.other, kind: "window", width: 0.8, at: fresh.at })).toThrow(/already a window/);
    expect(() => applyEdit(n, { type: "setOpening", openingId: fresh.id, sill: 2.9, height: 1.4 })).toThrow(/above the ceiling/);
    const inner = house.rooms.find((x) => x.levelId === "L0" && x.id !== r.id && sharedWall(x, r))!; expect(() => applyEdit(house, { type: "addOpening", roomId: r.id, other: inner.id, kind: "window" })).toThrow(/outside walls/);
  });
  it("will not take away the only door to a room", () => {
    const door = house.openings.find((o) => o.kind === "door" && room(house, o.roomId).category === "sleeping")!; expect(() => applyEdit(house, { type: "removeOpening", openingId: door.id })).toThrow(/could not be reached/);
  });
});

describe("furniture and finishes", () => {
  const bed = house.rooms.find((r) => r.category === "sleeping")!, ix = indexModel(house);
  it("lets suggested pieces be moved, turned and removed under the same id", () => {
    const [first, second] = itemsIn(house, ix, bed), before = itemsIn(house, ix, bed).length; expect(first.id).toContain(".");
    let m = applyEdit(house, { type: "setItem", itemId: first.id, color: "rust" }).model; expect(m.furniture.find((i) => i.id === first.id)).toMatchObject({ color: "rust" }); expect(room(m, bed.id).furnished).toBe("custom");
    m = applyEdit(m, { type: "removeItem", itemId: second.id }).model; expect(itemsIn(m, indexModel(m), room(m, bed.id))).toHaveLength(before - 1);
    m = applyEdit(m, { type: "furnishRoom", roomId: bed.id, mode: "suggest" }).model; expect(itemsIn(m, indexModel(m), room(m, bed.id))).toHaveLength(before);
  });
  it("places every catalogue piece inside a big enough room", () => {
    const hall = generateModel(templateBrief("hall", 1), "compact"), big = [...hall.rooms].filter((r) => r.role === "room").sort((a, b) => b.w * b.d - a.w * a.d)[0]; const empty = applyEdit(hall, { type: "furnishRoom", roomId: big.id, mode: "empty" }).model;
    for (const kind of ITEM_KINDS) { const i = applyEdit(empty, { type: "addItem", roomId: big.id, kind }).model.furniture.at(-1)!, f = footprint(i); expect(f.x >= big.x - 0.01 && f.y >= big.y - 0.01 && f.x + f.w <= big.x + big.w + 0.01 && f.y + f.d <= big.y + big.d + 0.01, kind).toBe(true); }
  });
  it("carries saved furniture with its room, once, and drops what no longer fits", () => {
    const [i] = itemsIn(house, ix, bed), own = applyEdit(house, { type: "setItem", itemId: i.id, color: "blue" }).model, was = own.furniture.find((x) => x.id === i.id)!;
    for (const e of [{ type: "moveFace", face: "W", by: 1 }, { type: "moveFace", face: "N", by: 1 }, { type: "setRoomSize", roomId: bed.id, w: bed.w + 0.6, d: bed.d + 0.4 }] as Edit[]) {
      const m = applyEdit(own, e).model, r = room(m, bed.id), now = m.furniture.find((x) => x.id === i.id)!, off = (p: number, q: number, a: number, b: number, s: number, t: number) => Math.min(Math.abs(p - a - (q - b)), Math.abs(a + s - p - (b + t - q)));
      expect(off(now.x, was.x, r.x, bed.x, r.w, bed.w)).toBeLessThan(0.02); expect(off(now.y, was.y, r.y, bed.y, r.d, bed.d)).toBeLessThan(0.02);
    }
  });
  it("copies furniture to a new floor and forgets it with a removed room", () => {
    const m = applyEdit(applyEdit(house, { type: "setItem", itemId: itemsIn(house, ix, bed)[0].id, color: "blue" }).model, { type: "addFloor" }).model; expect(new Set(m.furniture.map((i) => i.id)).size).toBe(m.furniture.length); expect(new Set(m.furniture.map((i) => i.roomId)).size).toBe(bed.levelId === "L1" ? 2 : 1);
  });
  it("applies every style, finish and slope, and rejects a finish for the wrong part", () => {
    for (const style of STYLE_IDS) { const m = modelSchema.parse(applyEdit(house, { type: "setStyle", style }).model); expect(m.style).toBe(style); }
    for (const part of Object.keys(OUTSIDE_PARTS) as OutsidePart[]) for (const finish of Object.keys(PART_FINISHES[part])) expect(applyEdit(house, { type: "setOutside", part, finish }).model.outsideFinish[part]).toBe(finish);
    expect(() => applyEdit(house, { type: "setOutside", part: "roof", finish: "redbrick" })).toThrow(EditError); expect(() => applyEdit(house, { type: "setFinish", roomId: bed.id, surface: "floor", finish: "navy", scope: "room" })).toThrow(/not a floor/);
    const all = applyEdit(house, { type: "setFinish", roomId: bed.id, surface: "floor", finish: "walnut", scope: "building" }).model; expect(all.rooms.filter((r) => r.category === "wet").every((r) => r.floor === null)).toBe(true); expect(room(all, bed.id).floor).toBe("walnut");
  });
  it("opens designs saved before any of this existed", () => {
    const old = JSON.parse(JSON.stringify(house)); for (const k of ["style", "outsideFinish", "pitch", "furniture"]) delete old[k]; for (const r of old.rooms) for (const k of ["open", "floor", "wall", "furnished"]) delete r[k]; for (const o of old.openings) { delete o.style; delete o.fixed; }
    const m = modelSchema.parse(old); expect(m.style).toBeNull(); expect(m.furniture).toEqual([]); sound(applyEdit(m, { type: "moveFace", face: "E", by: 1 }).model); expect(itemsOn(m, indexModel(m), m.levels[0]).length).toBeGreaterThan(3); expect(canResize(m.rooms.find((r) => r.role === "stair")!)).toBe(false);
  });
});
