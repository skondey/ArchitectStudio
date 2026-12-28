// The generator and editor must always give a gap-free, fully reachable plan.
import { describe, expect, it } from "vitest";
import { applyEdit, canResize, EditError, geometryProblems, roomLength, unreachableRooms } from "@/model/edit";
import { generateModel, LAYOUTS } from "@/model/generate";
import { area, hostWall, indexModel, openingSegment, segmentLength } from "@/model/geometry";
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
    b.spaces = b.spaces.filter((s) => s.name !== "Bedroom");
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

describe("edits", () => {
  const base = generateModel(templateBrief("house", 2), "compact");
  const r = base.rooms.find((x) => x.category === "living")!;
  it("moves one wall and keeps total area", () => {
    const { model, changes } = applyEdit(base, { type: "resizeRoom", roomId: r.id, length: roomLength(r) + 0.5 });
    expect(roomLength(model.rooms.find((x) => x.id === r.id)!)).toBeCloseTo(roomLength(r) + 0.5);
    expect(changes.length).toBeGreaterThan(1);
    expect(model.rooms.reduce((n, x) => n + area(x), 0)).toBeCloseTo(base.rooms.reduce((n, x) => n + area(x), 0), 0);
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
