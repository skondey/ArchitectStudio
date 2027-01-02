// "Bedroom ensuite" means a bedroom with its own bathroom, made by one request.
import { describe, expect, it } from "vitest";
import { demoEdits } from "@/ai/demo";
import { designPlumbing } from "@/engineering/services";
import { applyEdit, geometryProblems, unreachableRooms, editSchema, type Edit } from "@/model/edit";
import { area, indexModel } from "@/model/geometry";
import { generateModel } from "@/model/generate";
import { templateBrief } from "@/model/templates";

const house = generateModel(templateBrief("house", 2), "compact", 0), up = house.levels.find((l) => l.index === 1)!.id, ground = house.levels.find((l) => l.index === 0)!.id;
const run = (text: string, level = up) => { const r = demoEdits(text, house, level); return { r, result: r.edits.reduce((m, e) => applyEdit(m, e).model, house) }; };

describe("bedroom with an ensuite, in one request", () => {
  for (const text of ["add a bedroom ensuite", "add a bedroom with an ensuite", "add a bedroom with a bathroom", "add an ensuite bedroom", "add another bedroom with its own bathroom", "add a bedroom en-suite", "add a bedroom with ensuite on the ground floor"]) {
    it(`understands "${text}"`, () => {
      const { r, result } = run(text);
      expect(r.ask).toBeUndefined(); expect(r.edits).toHaveLength(1);
      const e = r.edits[0] as Extract<Edit, { type: "addRoom" }>; expect(e).toMatchObject({ type: "addRoom", category: "sleeping", ensuite: true });
      expect(e.name).not.toMatch(/ensuite|with|bathroom/i);
      const made = result.rooms.filter((x) => !house.rooms.some((o) => o.id === x.id)), bed = made.find((x) => x.category === "sleeping")!, suite = made.find((x) => x.name === "Ensuite")!;
      expect(made).toHaveLength(2); expect(bed.name).toBe(e.name); expect(suite.category).toBe("wet"); expect(suite.within).toBe(bed.id);
      expect(bed.levelId).toBe(/ground/.test(text) ? ground : up); expect(suite.levelId).toBe(bed.levelId);
      expect(area(bed)).toBeGreaterThan(11); expect(area(suite)).toBeGreaterThan(3);
      expect(result.openings.some((o) => o.kind === "door" && [o.roomId, o.other].sort().join() === [suite.id, bed.id].sort().join())).toBe(true);
      expect(geometryProblems(result)).toEqual([]); expect(unreachableRooms(result)).toEqual([]);
    });
  }
  it("names the bedroom as asked and gives it the next number", () => {
    expect((run("add a master bedroom with ensuite").r.edits[0] as { name: string }).name).toBe("Master bedroom");
    expect((run("add a guest bedroom en-suite").r.edits[0] as { name: string }).name).toBe("Guest bedroom");
    const numbered = generateModel(templateBrief("house", 2), "compact", 0).rooms.filter((r) => /^Bedroom( \d+)?$/.test(r.name)).length;
    const name = (run("add a bedroom with an ensuite").r.edits[0] as { name: string }).name; expect(numbered === 0 ? name === "Bedroom" : /^Bedroom \d+$/.test(name)).toBe(true);
  });
  it("keeps the bedroom size that was asked for, and plumbs the ensuite", () => {
    const { r, result } = run("add a bedroom of 16 m2 with an ensuite"), bed = result.rooms.find((x) => !house.rooms.some((o) => o.id === x.id) && x.category === "sleeping")!;
    expect((r.edits[0] as { area: number }).area).toBe(16); expect(bed.target).toBe(16); expect(area(bed)).toBeGreaterThan(16 * 0.85);
    const suite = result.rooms.find((x) => x.name === "Ensuite")!, p = designPlumbing(result, indexModel(result));
    expect(p.fixtures.some((f) => f.roomId === suite.id && f.kind === "WC")).toBe(true);
  });
  it("says which neighbours lose space when the new bedroom is squeezed in", () => {
    const e = demoEdits("add a bedroom with an ensuite", house, up).edits[0], r = applyEdit(house, e);
    expect(r.warnings.some((w) => /takes space from its neighbours/.test(w))).toBe(true);
    expect(r.warnings.find((w) => /takes space/.test(w))).toMatch(/\d+(\.\d)? m²/);
  });
  it("still puts an ensuite into a bedroom that is already there", () => {
    const r = demoEdits("add an ensuite to the master bedroom", house, up);
    expect(r.edits[0]).toMatchObject({ type: "addRoomInside", name: "Ensuite" });
  });
  it("is a valid edit for the assistant's own commands, and says why when it cannot fit", () => {
    expect(editSchema.safeParse({ type: "addRoom", levelId: up, name: "Bedroom", category: "sleeping", area: 14, ensuite: true }).success).toBe(true);
    expect(() => applyEdit(house, { type: "addRoom", levelId: up, name: "Bedroom", category: "sleeping", area: 1900, ensuite: true })).toThrow();
  });
});