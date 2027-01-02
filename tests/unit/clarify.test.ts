// Vague requests get a question, or use the room that is picked, instead of a guess.
import { describe, expect, it } from "vitest";
import { demoEdits } from "@/ai/demo";
import { generateModel } from "@/model/generate";
import { templateBrief } from "@/model/templates";

const house = generateModel(templateBrief("house", 2), "compact", 0), upper = house.levels.find((l) => l.index === 1)!.id, ground = house.levels.find((l) => l.index === 0)!.id;
const bedrooms = house.rooms.filter((r) => r.levelId === upper && r.category === "sleeping");

describe("questions instead of guesses", () => {
  it("asks which bedroom when several fit the words and none is picked", () => {
    expect(bedrooms.length).toBeGreaterThan(1);
    const r = demoEdits("make the bedroom bigger", house, upper);
    expect(r.edits).toEqual([]); expect(r.ask).toBe(true);
    for (const b of bedrooms) expect(r.reply).toContain(b.name);
    expect(r.reply).toMatch(/Select the room/);
  });
  it("uses the picked room when it is one of the rooms that fit", () => {
    const pick = bedrooms.at(-1)!, r = demoEdits("make the bedroom bigger", house, upper, pick.id);
    expect(r.ask).toBeUndefined(); expect(r.edits).toHaveLength(1); expect(r.edits[0]).toMatchObject({ type: "resizeRoom", roomId: pick.id });
  });
  it("does not ask when the full name is said or only one room fits", () => {
    const one = demoEdits("make the kitchen bigger", house, ground);
    expect(one.ask).toBeUndefined(); expect(one.edits).toHaveLength(1);
    const named = bedrooms.find((b) => /^master/i.test(b.name)), r = named && demoEdits(`make the ${named.name.toLowerCase()} bigger`, house, upper);
    if (r) { expect(r.ask).toBeUndefined(); expect(r.edits[0]).toMatchObject({ roomId: named!.id }); }
  });
  it("asks which room for 'it' and 'this' when nothing is picked, and uses the picked room when one is", () => {
    const q = demoEdits("make it bigger", house, ground); expect(q.ask).toBe(true); expect(q.edits).toEqual([]);
    const pick = house.rooms.find((r) => r.levelId === ground && r.name.startsWith("Living"))!, r = demoEdits("make it bigger", house, ground, pick.id);
    expect(r.ask).toBeUndefined(); expect(r.edits[0]).toMatchObject({ type: "resizeRoom", roomId: pick.id });
  });
  it("asks which room for a window or door with none named, and places it in the picked room", () => {
    const q = demoEdits("add a window", house, ground); expect(q.ask).toBe(true); expect(q.edits).toEqual([]);
    const kitchen = house.rooms.find((r) => r.levelId === ground && /kitchen/i.test(r.name))!, r = demoEdits("add a window", house, ground, kitchen.id);
    expect(r.ask).toBeUndefined(); expect(r.edits[0]).toMatchObject({ type: "addOpening", roomId: kitchen.id, kind: "window" });
  });
  it("still changes the whole building for a size and leaves adding rooms alone", () => {
    expect(demoEdits("make the house 14 m wide", house, ground).edits[0]).toMatchObject({ type: "resizeBuilding", width: 14 });
    expect(demoEdits("add a study", house, ground).edits[0]).toMatchObject({ type: "addRoom" });
  });
});