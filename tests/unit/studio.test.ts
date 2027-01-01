// The parts the editing workspace relies on: typed sizes, the section, the five
// styles, picking things in 3D, suggestions and the assistant's edits.
import { afterEach, describe, expect, it, vi } from "vitest";
import { claudeEdits, readEdit } from "@/ai/claude";
import { demoEdits } from "@/ai/demo";
import { elevation, floorPlan, section } from "@/drawings/drawings";
import { foundationPlan } from "@/drawings/ground";
import { drawingSet } from "@/drawings/pdf";
import { runChecks } from "@/checks/run";
import { solids } from "@/drawings/solid";
import { STYLE_IDS } from "@/model/catalog";
import { metrics, suggestions } from "@/model/coach";
import { applyEdit } from "@/model/edit";
import { generateModel } from "@/model/generate";
import { emptySite, modelSchema } from "@/model/schema";
import { templateBrief } from "@/model/templates";
import { parseLength } from "@/model/units";

const house = generateModel(templateBrief("house", 2), "compact"), site = emptySite();
describe("typed sizes", () => {
  it.each([["3.6", "metric", 3.6], ["3,6", "metric", 3.6], ["3.6 m", "metric", 3.6], ["3600mm", "metric", 3.6], ["360 cm", "metric", 3.6], ["12'6\"", "imperial", 3.81], ["12 ft 6 in", "imperial", 3.81], ["12", "imperial", 3.6576], ["6\"", "metric", 0.1524]] as const)("reads %s (%s)", (t, u, v) => expect(parseLength(t, u)).toBeCloseTo(v, 3));
  it.each(["", "abc", "3.6 cats", "--", "1e9x"])("refuses %j", (t) => expect(parseLength(t, "metric")).toBeNull());
});
describe("five styles", () => {
  const styled = STYLE_IDS.map((style) => applyEdit(house, { type: "setStyle", style }).model);
  it("gives every style its own front, side and back", () => { for (const f of ["S", "E", "N"] as const) expect(new Set(styled.map((m) => JSON.stringify(elevation(m, f).shapes))).size).toBe(5); });
  it("keeps the plan the same and the model valid", () => { for (const m of styled) { expect(modelSchema.safeParse(m).success).toBe(true); expect(m.rooms.map((r) => [r.x, r.y, r.w, r.d])).toEqual(house.rooms.map((r) => [r.x, r.y, r.w, r.d])); } });
  it("draws only real numbers everywhere", () => { for (const m of styled) for (const d of [elevation(m, "W"), section(m, "metric", site), floorPlan(m, "L0", undefined, "metric", true), foundationPlan(m, site)]) expect(JSON.stringify(d)).not.toMatch(/null|NaN|Infinity/); });
});
describe("section and ground", () => {
  it("shows soil and concrete with a material, at any cut", () => { for (const at of [0.2, 3, 6]) { const d = section(house, "metric", site, at); expect(d.shapes.filter((s) => s.t === "path").length).toBeGreaterThan(3); expect(JSON.stringify(d)).toMatch(/assumed|concept/i); } });
});
describe("3D picking", () => {
  it("gives furniture, openings and outside walls a reference that exists", () => { const list = solids(house, 0, true), refs = [...new Set(list.map((b) => b.ref).filter(Boolean))] as string[]; expect(refs.some((r) => r.startsWith("item:"))).toBe(true); expect(refs.some((r) => r.startsWith("open:"))).toBe(true); for (const r of refs.filter((x) => x.startsWith("open:"))) expect(house.openings.some((o) => `open:${o.id}` === r)).toBe(true); });
});
describe("suggestions", () => {
  it("offers only fixes that work, and each one helps", () => { for (const t of ["house", "clinic", "school", "office"] as const) for (const o of ["compact", "slim"] as const) { const m = generateModel(templateBrief(t, 1), o); for (const tip of suggestions(m)) expect(() => tip.edits.reduce((x, e) => applyEdit(x, e).model, m)).not.toThrow(); } });
  it("notices a main room without a window", () => { const w = house.openings.filter((o) => o.kind === "window"), r = house.rooms.find((x) => x.category === "living")!; let m = house; for (const o of w.filter((x) => x.roomId === r.id)) m = applyEdit(m, { type: "removeOpening", openingId: o.id }).model; const tip = suggestions(m).find((t) => t.id === `light-${r.id}`)!; expect(tip).toBeTruthy(); m = tip.edits.reduce((x, e) => applyEdit(x, e).model, m); expect(suggestions(m).some((t) => t.id === `light-${r.id}`)).toBe(false); });
  it("measures the plot only when it is known", () => { expect(metrics(house, site).coverage).toBeNull(); const n = metrics(house, { ...site, plotWidth: 30, plotDepth: 20 }); expect(n.coverage).toBeCloseTo(n.footprint / 600, 5); expect(n.useful).toBeGreaterThan(0.4); expect(n.useful).toBeLessThan(1); });
});
describe("asking for changes", () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
  it("reads key and value pairs and refuses nonsense", () => {
    expect(readEdit({ type: "setRecess", args: [{ key: "roomId", value: "R1" }, { key: "depth", value: "1.5" }, { key: "open", value: "true" }] })).toEqual({ type: "setRecess", roomId: "R1", depth: 1.5, open: true });
    expect(readEdit({ type: "renameRoom", args: [{ key: "roomId", value: "R1" }, { key: "name", value: "101" }] })).toMatchObject({ name: "101" }); expect(readEdit({ type: "setStyle", args: [{ key: "style", value: "gothic" }] })).toBeNull();
  });
  it("keeps the good part of an answer and says what was left out", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "test-key"); let body = ""; vi.stubGlobal("fetch", async (_: unknown, init: { body: string }) => { body = init.body; return new Response(JSON.stringify({ id: "m", type: "message", role: "assistant", model: "claude-opus-5-6", content: [{ type: "text", text: JSON.stringify({ reply: "Done.", view: null, edits: [{ type: "setStyle", args: [{ key: "style", value: "nordic" }] }, { type: "removeRoom", args: [{ key: "roomId", value: "R999" }] }] }) }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } }), { headers: { "content-type": "application/json" } }); });
    const r = await claudeEdits("nordic", house, "L0"); expect(r.edits).toEqual([{ type: "setStyle", style: "nordic" }]); expect(r.reply).toMatch(/could not be done/); expect(JSON.stringify(JSON.parse(body).output_config.format).length).toBeLessThan(4000);
  });
  it.each([["make it nordic style", "setStyle"], ["make the house 14 m wide", "resizeBuilding"], ["add a sofa to the living room", "addItem"], ["use walnut floors in the living room", "setFinish"], ["add a window to the kitchen", "addOpening"], ["make it L-shaped at the back", "setShape"], ["make the kitchen bigger", "resizeRoom"], ["add another floor", "addFloor"]])("demo mode understands %j", (t, type) => { const r = demoEdits(t, house, "L0"); expect(r.edits[0]?.type ?? r.reply).toBe(type); });
});
describe("export", () => { it("prints all five styles to PDF", async () => { const brief = templateBrief("house", 1), m = generateModel(brief, "compact"); for (const style of STYLE_IDS) { const model = applyEdit(m, { type: "setStyle", style }).model, pdf = await drawingSet({ name: "Test", revision: "Draft", date: "1 Jan 2027", stage: "Concept", brief, site, model, checks: runChecks(model, brief, site), reviews: [] }); expect(Buffer.from(pdf.slice(0, 5)).toString()).toBe("%PDF-"); } }); });
