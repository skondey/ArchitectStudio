// The generator and editor must always give a gap-free, fully reachable plan.
import { describe, expect, it } from "vitest";
import { applyEdit, canResize, EditError, geometryProblems, roomLength, unreachableRooms } from "@/model/edit";
import { generateModel, LAYOUTS } from "@/model/generate";
import { area, cell, hostWall, recess, indexModel, openingSegment, segmentLength } from "@/model/geometry";
import { BUILDING_TYPES, briefSchema, modelSchema, type Brief } from "@/model/schema";
import { makeSpace, templateBrief } from "@/model/templates";

const sound = (brief: Brief, kind: (typeof LAYOUTS)[number]["kind"]) => {
  const m = generateModel(brief, kind), ix = indexModel(m);
  modelSchema.parse(m);
  expect(geometryProblems(m)).toEqual([]);
  expect(unreachableRooms(m).map((r) => r.name)).toEqual([]);
  expect(new Set(m.rooms.map((r) => r.id)).size).toBe(m.rooms.length);
  expect(new Set(m.openings.map((o) => o.id)).size).toBe(m.openings.length);
  for (const o of m.openings) { expect(hostWall(m, ix, o), o.id).not.toBeNull(); expect(segmentLength(openingSegment(m, ix, o)!)).toBeGreaterThan(0.45); }
  const up = m.levels.filter((l) => l.index >= 0).sort((a, b) => a.index - b.index);
  up.slice(1).forEach((l, i) => expect(l.width).toBeLessThanOrEqual(up[i].width + 0.01));
  return m;
};

describe("generated layouts", () => {
  for (const type of BUILDING_TYPES) for (const storeys of [1, 2, 3, 6, 14]) for (const { kind } of LAYOUTS)
    it(`${type}, ${storeys} storeys, ${kind}`, () => { const b = templateBrief(type, storeys); briefSchema.parse(b); sound(b, kind); });

  it("keeps every requested room, including the four-bedroom example", () => {
    const b = templateBrief("house", 2);
    b.spaces = b.spaces.filter((s) => s.category !== "sleeping");
    b.spaces.push(makeSpace(20, ["Bedroom", "sleeping", 3, 15, "upper"]), makeSpace(21, ["Accessible bedroom", "sleeping", 1, 18, "ground", { stepFree: true }]));
    const m = sound(b, "compact");
    expect(m.rooms.filter((r) => r.category === "sleeping")).toHaveLength(4);
    expect(m.rooms.find((r) => r.name === "Accessible bedroom")!.levelId).toBe("L0");
    expect(m.outside.map((o) => o.kind).sort()).toEqual(["parking", "terrace"]);
  });
  it("supports basements and a 40-storey tower", () => {
    const b = templateBrief("mixed", 40); b.basements = 3;
    b.spaces.push(makeSpace(30, ["Parking level", "parking", 3, 600, "basement"]));
    const m = sound(b, "compact");
    expect(m.levels).toHaveLength(43);
    expect(m.openings.some((o) => o.kind === "window" && o.levelId === "L-1")).toBe(false);
  });
  it("is repeatable", () => expect(generateModel(templateBrief("clinic", 3), "compact")).toEqual(generateModel(templateBrief("clinic", 3), "compact")));
});

describe("porches, verandas and balconies", () => {
  it("gives every house a porch, and outdoor cover on each floor", () => {
    for (const storeys of [1, 2, 3]) for (const { kind } of LAYOUTS) {
      const m = sound(templateBrief("house", storeys), kind);
      expect(m.rooms.find((r) => r.role === "entrance")!.setback).toBeGreaterThan(0.8);
      for (const l of m.levels) expect(m.rooms.some((r) => r.levelId === l.id && recess(r)), `${storeys} ${kind} ${l.name}`).toBe(true);
    }
  });
  it("never shrinks rooms below the brief to make space for them", () => {
    for (const type of ["house", "apartments", "clinic", "hotel"] as const) for (const storeys of [1, 2, 3]) for (const { kind } of LAYOUTS)
      for (const r of generateModel(templateBrief(type, storeys), kind).rooms) if (r.target) expect(area(r), `${type} ${storeys} ${kind} ${r.name}`).toBeGreaterThanOrEqual(r.target * 0.9);
  });
  it("still opens designs saved before they existed", () => {
    const old = JSON.parse(JSON.stringify(generateModel(templateBrief("clinic", 2), "compact"))) as { rooms: Record<string, unknown>[] };
    for (const r of old.rooms) { if (r.setback) { r.d = Number(r.d) + Number(r.setback); if (r.strip !== "S") r.y = Number(r.y) - Number(r.setback); } delete r.setback; }
    const m = modelSchema.parse(old); expect(geometryProblems(m)).toEqual([]); expect(m.rooms.every((r) => r.setback === 0)).toBe(true);
  });
  it("keeps the plan sound when rooms beside them are resized, swapped, added or removed", () => {
    for (const { kind } of LAYOUTS) {
      const m = generateModel(templateBrief("house", 2), kind), stepped = m.rooms.filter((r) => r.setback && canResize(r));
      for (const r of stepped) for (const by of [-0.4, 0.4]) { const n = applyEdit(m, { type: "resizeRoom", roomId: r.id, length: roomLength(r) + by }).model; expect(geometryProblems(n)).toEqual([]); expect(unreachableRooms(n)).toEqual([]); }
      for (const r of stepped) { const o = m.rooms.find((x) => x.levelId === r.levelId && x.strip === r.strip && x !== r && canResize(x)); if (o) expect(geometryProblems(applyEdit(m, { type: "swapRooms", roomId: r.id, otherId: o.id }).model)).toEqual([]); }
      for (const l of m.levels) expect(geometryProblems(applyEdit(m, { type: "addRoom", levelId: l.id, name: "Study", category: "work", area: 7 }).model)).toEqual([]);
      const gone = stepped.find((r) => r.role === "room")!; expect(geometryProblems(applyEdit(m, { type: "removeRoom", roomId: gone.id }).model)).toEqual([]);
    }
  });
});

describe("edits", () => {
  const base = generateModel(templateBrief("house", 2), "compact");
  const r = base.rooms.find((x) => x.category === "living")!;
  it("moves one wall and keeps total area", () => {
    const { model, changes } = applyEdit(base, { type: "resizeRoom", roomId: r.id, length: roomLength(r) + 0.5 });
    expect(roomLength(model.rooms.find((x) => x.id === r.id)!)).toBeCloseTo(roomLength(r) + 0.5);
    expect(changes.length).toBeGreaterThan(1);
    // Verandas and balconies count too: moving a wall beside one trades indoor for covered space.
    const covered = (m: typeof base) => m.rooms.reduce((n, x) => n + area(cell(x)), 0);
    expect(covered(model)).toBeCloseTo(covered(base), 1);
  });
  it("does not change the model it was given", () => { const copy = structuredClone(base); applyEdit(base, { type: "addFloor" }); expect(base).toEqual(copy); });
  it("refuses impossible sizes", () => expect(() => applyEdit(base, { type: "resizeRoom", roomId: r.id, length: 60 })).toThrow(EditError));
  it("adds and removes rooms and floors", () => {
    const a = applyEdit(base, { type: "addRoom", levelId: "L0", name: "Study", category: "work", area: 9 }).model;
    expect(unreachableRooms(a)).toEqual([]);
    const study = a.rooms.find((x) => x.name === "Study")!;
    const b = applyEdit(a, { type: "removeRoom", roomId: study.id }).model;
    expect(b.rooms.some((x) => x.name === "Study")).toBe(false);
    const c = applyEdit(b, { type: "addFloor" }).model;
    expect(c.levels).toHaveLength(3); expect(unreachableRooms(c)).toEqual([]);
    expect(applyEdit(c, { type: "removeFloor" }).model.levels).toHaveLength(2);
  });
  it("keeps a window width and a deleted window through later edits", () => {
    const [w1, w2] = base.openings.filter((o) => o.kind === "window" && o.levelId === "L0");
    let m = applyEdit(base, { type: "setOpening", openingId: w1.id, width: 1.23 }).model;
    m = applyEdit(m, { type: "removeOpening", openingId: w2.id }).model;
    m = applyEdit(m, { type: "resizeRoom", roomId: r.id, length: roomLength(r) - 0.3 }).model;
    expect(m.openings.find((o) => o.id === w1.id)!.width).toBe(1.23);
    expect(m.openings.some((o) => o.id === w2.id)).toBe(false);
  });
  it("swaps rooms on one side", () => {
    const side = base.rooms.filter((x) => x.levelId === "L1" && x.strip === "S" && canResize(x));
    const m = applyEdit(base, { type: "swapRooms", roomId: side[0].id, otherId: side[1].id }).model;
    expect(geometryProblems(m)).toEqual([]);
  });
});
