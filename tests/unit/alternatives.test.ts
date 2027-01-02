// Alternatives must meet the brief, differ in measured ways, and be rebuilt exactly from their key.
import { describe, expect, it } from "vitest";
import { demoBrief } from "@/ai/demo";
import { alternativeKeys, buildAlternative, diversity, generateAlternatives, MIN_DIVERSITY, parseKey, programProblems, SHAPES, type Alternatives } from "@/model/alternatives";
import { geometryProblems, unreachableRooms } from "@/model/edit";
import { generateModel, LAYOUTS } from "@/model/generate";
import { round } from "@/model/geometry";
import { BUILDING_TYPES, modelSchema, type Brief, type BuildingModel } from "@/model/schema";
import { templateBrief } from "@/model/templates";

const flatsBrief = demoBrief("Design a four-story, eight-unit apartment building with two apartments on each floor with one stairs and a shared lobby", null).brief;
const briefs: [string, Brief][] = [["house, 2 floors", templateBrief("house", 2)], ["house, 1 floor", templateBrief("house", 1)], ["four-storey flats", flatsBrief]];
const found = new Map<string, { result: Alternatives; ms: number }>();
for (const [name, brief] of briefs) { const t = performance.now(); const result = generateAlternatives(brief); found.set(name, { result, ms: performance.now() - t }); }

/** A plan flipped left to right (or front to back). Nothing about the rooms changes except where they sit. */
function mirror(m: BuildingModel, axis: "x" | "y"): BuildingModel {
  const c = structuredClone(m), level = new Map(c.levels.map((l) => [l.id, l]));
  const swap: Record<string, string> = axis === "x" ? { W: "E", E: "W" } : { S: "N1", N1: "S", N2: "S" };
  for (const r of c.rooms) {
    const l = level.get(r.levelId)!;
    if (axis === "x") r.x = round(l.width - r.x - r.w); else r.y = round(l.depth - r.y - r.d);
    r.strip = swap[r.strip] ?? r.strip;
  }
  if (c.courtyard) { const top = c.levels[0]; if (axis === "x") c.courtyard.x = round(top.width - c.courtyard.x - c.courtyard.w); else c.courtyard.y = round(top.depth - c.courtyard.y - c.courtyard.d); }
  return c;
}
const digest = (m: BuildingModel) => { let h = 2166136261; for (const ch of JSON.stringify(m.rooms.map((r) => [r.levelId, r.name, r.x, r.y, r.w, r.d]))) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return (h >>> 0).toString(16); };

describe.each(briefs)("alternatives for %s", (name, brief) => {
  const { result, ms } = found.get(name)!, list = result.alternatives;
  it("offers three plans, or says why not", () => {
    expect(list).toHaveLength(3);
    expect(result.shortfall).toBeNull();
    expect(new Set(list.map((a) => a.key)).size).toBe(3);
    expect(new Set(list.map((a) => a.name)).size).toBe(3);
  });
  it("meets the program, with sound geometry and every room reachable", () => {
    for (const a of list) {
      modelSchema.parse(a.model);
      expect(programProblems(brief, a.model), a.key).toEqual([]);
      expect(geometryProblems(a.model), a.key).toEqual([]);
      expect(unreachableRooms(a.model).map((r) => r.name), a.key).toEqual([]);
    }
  });
  it("keeps every pair of plans apart by at least the minimum diversity", () => {
    for (const [i, a] of list.entries()) for (const b of list.slice(i + 1)) expect(diversity(a.model, b.model), `${a.key} and ${b.key}`).toBeGreaterThanOrEqual(MIN_DIVERSITY);
  });
  it("scores a mirrored copy as the same plan", () => {
    for (const a of list) for (const axis of ["x", "y"] as const) expect(diversity(a.model, mirror(a.model, axis)), `${a.key} mirrored ${axis}`).toBeLessThan(0.02);
    expect(diversity(list[0].model, list[0].model)).toBe(0);
    expect(diversity(list[0].model, list[1].model)).toBe(diversity(list[1].model, list[0].model));
  });
  it("is not made new by a different outline alone", () => {
    const base = buildAlternative(brief, "compact.0.straight");
    for (const shape of SHAPES.slice(1)) { let m: BuildingModel; try { m = buildAlternative(brief, `compact.0.${shape}`); } catch { continue; } expect(diversity(base, m), shape).toBeLessThan(MIN_DIVERSITY); }
  });
  it("rebuilds every key into the identical model", () => {
    for (const a of list) expect(buildAlternative(brief, a.key)).toEqual(a.model);
    expect(alternativeKeys(brief)).toEqual(list.map((a) => a.key));
  });
  it("describes each plan from measured numbers", () => {
    for (const a of list) {
      expect(a.summary).toContain(`${Math.round(a.metrics.netArea)} m²`);
      expect(a.summary).toContain(`${Math.round(a.metrics.circulation * 100)}%`);
      expect(a.summary).toContain(`${Math.round(a.metrics.wall)} m of outside wall`);
      expect(a.metrics.netArea).toBeGreaterThan(0);
      expect(a.differences.length).toBeGreaterThan(0);
    }
    expect(new Set(list.map((a) => a.summary)).size).toBe(3);
  });
  it("finishes in a few seconds", () => { expect(ms).toBeLessThan(15000); });
});

describe("the four-storey flats", () => {
  const list = found.get("four-storey flats")!.result.alternatives;
  it("keep two flats on every floor, one stair, and a separate door for each flat onto the corridor", () => {
    for (const { model, key } of list) for (const l of model.levels) {
      expect(model.rooms.filter((r) => r.levelId === l.id && r.role === "stair"), key).toHaveLength(1);
      const units = new Set(model.rooms.filter((r) => r.levelId === l.id && r.unit).map((r) => r.unit));
      expect(units.size, `${key} ${l.name}`).toBe(2);
      for (const unit of units) {
        const own = new Set(model.rooms.filter((r) => r.unit === unit).map((r) => r.id));
        const entries = model.openings.filter((o) => o.levelId === l.id && o.kind === "door" && own.has(o.roomId) !== own.has(o.other));
        expect(entries, `${key} ${l.name}`).toHaveLength(1);
        expect(model.rooms.find((r) => r.id === (own.has(entries[0].roomId) ? entries[0].other : entries[0].roomId))!.role).toBe("corridor");
      }
    }
    expect(list.every((a) => a.model.rooms.some((r) => r.name === "Shared lobby"))).toBe(true);
  });
});

describe("variants", () => {
  it("give the standard plan at variant 0 for every building type and layout kind", () => {
    const baseline: Record<string, string> = {
      "house.compact": "7bc782fa", "house.slim": "5ec3a40b", "house.courtyard": "8eacc398", "apartments.compact": "51b43214", "apartments.slim": "f020789c", "apartments.courtyard": "e19cc7c2",
      "school.compact": "9212bcb0", "school.slim": "cb592a9e", "school.courtyard": "5015d0e4", "clinic.compact": "7b69f326", "clinic.slim": "11bf32d4", "clinic.courtyard": "9735557",
      "hall.compact": "b97aaf1f", "hall.slim": "d1dc2a1b", "hall.courtyard": "30e15b93", "office.compact": "15b54582", "office.slim": "c9b1740e", "office.courtyard": "f5170ef4",
      "hotel.compact": "bb75a06e", "hotel.slim": "6f7af6ab", "hotel.courtyard": "a76eefa7", "shop.compact": "3ed4262", "shop.slim": "ac3ac266", "shop.courtyard": "619d8eef",
      "worship.compact": "17e93f28", "worship.slim": "7e80f700", "worship.courtyard": "88639ff4", "warehouse.compact": "e5d38315", "warehouse.slim": "3c83b30a", "warehouse.courtyard": "8d092111",
      "mixed.compact": "dc356965", "mixed.slim": "427ba406", "mixed.courtyard": "78244b87", "other.compact": "8c0d335", "other.slim": "8c0d335", "other.courtyard": "21d70208",
    };
    // These digests were taken from generateModel before variants existed, on each type's two-storey starter brief.
    for (const type of BUILDING_TYPES) for (const { kind } of LAYOUTS) {
      const b = templateBrief(type, 2), m = generateModel(b, kind, 0);
      expect(digest(m), `${type} ${kind}`).toBe(baseline[`${type}.${kind}`]);
      expect(m).toEqual(generateModel(b, kind));
    }
  });
  it("repeat exactly and change how the rooms are arranged", () => {
    const b = templateBrief("house", 2);
    expect(generateModel(b, "compact", 2)).toEqual(generateModel(b, "compact", 2));
    expect(diversity(generateModel(b, "compact", 0), generateModel(b, "compact", 2))).toBeGreaterThanOrEqual(MIN_DIVERSITY);
  });
  it("must be whole numbers, 0 or more", () => {
    for (const v of [-1, 1.5, Number.NaN]) expect(() => generateModel(templateBrief("house", 1), "compact", v)).toThrow(Error);
  });
});

describe("keys", () => {
  it("accept only a layout kind, a variant and a shape", () => {
    expect(parseKey("compact.2.L")).toEqual({ kind: "compact", variant: 2, shape: "L" });
    for (const bad of ["compact", "compact.2", "compact.2.Z", "compact.100.L", "compact.-1.L", "Compact.2.L", " compact.2.L", "compact.2.L\n", "../compact.2.L", "compact.2.L.x", ""]) expect(parseKey(bad), bad).toBeNull();
    expect(() => buildAlternative(templateBrief("house", 1), "compact.2.Z")).toThrow("not one of the options");
  });
  it("throw a plain error when the combination does not meet the brief", () => {
    // The flats in this starter brief come out below 90% of their requested size in every plan the generator makes.
    expect(() => buildAlternative(templateBrief("mixed", 3), "compact.0.straight")).toThrow(Error);
  });
});

describe("a brief that no plan can meet", () => {
  it("returns nothing and explains why, never a plan that drops a requirement", () => {
    const r = generateAlternatives(templateBrief("mixed", 3));
    expect(r.alternatives).toHaveLength(0);
    expect(r.shortfall).toMatch(/No layout meets this brief/);
    expect(r.shortfall).toMatch(/Two-bedroom flat/);
  });
});
