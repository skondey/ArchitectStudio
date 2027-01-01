// Tests the Claude adapter with fake network replies. No real request is sent.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AiError, claudeBrief, claudeEdits, claudeSoil } from "@/ai/claude";
import { mergeReadings, readSoilText } from "@/engineering/soil";
import { generateModel } from "@/model/generate";
import { templateBrief } from "@/model/templates";

const good = { reply: "A clinic.", questions: [], title: "Clinic", buildingType: "clinic", typeLabel: "Maternity clinic", storeys: 99, basements: 0, roof: "flat", stairs: 0, budget: "", priorities: "", spaces: [{ name: "Ward", category: "care", count: 3, area: 40, floor: "ground", stepFree: true, bedrooms: 0 }], assumptions: ["One ward per floor"], unsupported: [] };
const answer = (text: string, stop_reason = "end_turn") => new Response(JSON.stringify({ id: "msg_1", type: "message", role: "assistant", model: "claude-opus-5-6", content: [{ type: "text", text }], stop_reason, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } }), { headers: { "content-type": "application/json" } });
const reply = (make: () => Response) => { const f = vi.fn(async (..._a: unknown[]) => { void _a; return make(); }); vi.stubGlobal("fetch", f); return f; };
beforeEach(() => { vi.stubEnv("ANTHROPIC_API_KEY", "test-key"); vi.spyOn(console, "error").mockImplementation(() => {}); });
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe("Claude adapter", () => {
  it("keeps the brief inside the app's limits and never confirms it", async () => {
    const f = reply(() => answer(JSON.stringify(good))), { brief } = await claudeBrief("a maternity clinic", null);
    expect(brief).toMatchObject({ storeys: 40, confirmed: false, typeLabel: "Maternity clinic" }); expect(brief.assumptions[0].confirmed).toBe(false); expect(brief.unsupported.join()).toMatch(/40 storeys/);
    const sent = JSON.parse((f.mock.calls[0][1] as { body: string }).body); expect(sent).toMatchObject({ model: "claude-opus-5-6", fallbacks: "default", output_config: { effort: "low" } }); expect(sent.temperature).toBeUndefined();
  });
  it.each([["a refusal", () => answer("", "refusal")], ["a cut-off answer", () => answer("{\"reply\":", "max_tokens")], ["a broken answer", () => answer("not json")], ["a wrong key", () => new Response("{}", { status: 401 })], ["a bad request", () => new Response("{}", { status: 400 })]])("reports %s as a failure", async (_, make) => { reply(make); await expect(claudeBrief("a house", null)).rejects.toBeInstanceOf(AiError); });
  it("refuses edits that name rooms that do not exist", async () => { const m = generateModel(templateBrief("house", 1), "compact"); reply(() => answer(JSON.stringify({ reply: "Done", edits: [{ type: "removeRoom", args: [{ key: "roomId", value: "R999" }] }], view: null }))); await expect(claudeEdits("remove it", m, "L0")).rejects.toThrow(); });
  const page = "GEOTECHNICAL REPORT. Site investigation for a two storey house. Trial pit TP1 was dug to 3.0 m. The allowable bearing capacity for pad footings is 180 kPa at 1.2 m depth. Groundwater was not met. Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat. Duis aute irure dolor in reprehenderit.";
  const soil = { isGroundReport: true, summary: "A trial pit report.", bearing: 180, bearingQuote: "The allowable bearing capacity for pad footings is 180 kPa", bearingPage: 1, foundingDepth: 1.2, foundingQuote: "at 1.2 m depth", groundwaterDepth: null, groundwaterQuote: "", layers: [], warnings: ["Check the fill near the surface."] };
  it("reads a ground report and clamps what Claude returns", async () => {
    const f = reply(() => answer(JSON.stringify({ ...soil, bearing: 9e9, foundingDepth: 400, layers: [{ from: 3, to: 1, description: "bad", spt: 3, quote: "x" }, { from: 0, to: 1, description: "Clay", spt: 400, quote: "Clay" }] })));
    const r = await claudeSoil({ text: page });
    expect(r.bearing).toBeNull(); expect(r.foundingDepth).toBeNull(); expect(r.layers).toEqual([{ from: 0, to: 1, description: "Clay", spt: null, quote: "Clay" }]);
    expect(JSON.stringify(JSON.parse((f.mock.calls[0][1] as { body: string }).body).messages)).toContain("Ground report text");
  });
  it("sends a scanned report as a document, not as text", async () => {
    const f = reply(() => answer(JSON.stringify(soil))); await claudeSoil({ data: new Uint8Array([37, 80, 68, 70]), mime: "application/pdf" });
    expect(JSON.parse((f.mock.calls[0][1] as { body: string }).body).messages[0].content[0]).toMatchObject({ type: "document", source: { type: "base64", media_type: "application/pdf" } });
  });
  it("accepts Claude's numbers only when its quotes are in the report, and flags the rest", () => {
    const local = readSoilText([page]), good = mergeReadings({ ...local, bearing: null, evidence: [], notes: [] }, soil, [page]);
    expect(good.bearing).toBe(180); expect(good.checked).toBe(true); expect(good.evidence[0].verified).toBe(true);
    const made = mergeReadings({ ...local, bearing: null, foundingDepth: null, evidence: [], notes: [] }, { ...soil, bearing: 400, bearingQuote: "The allowable bearing capacity is 400 kPa for all footings" }, [page]);
    expect(made.checked).toBe(false); expect(made.evidence.find((e) => e.field === "Allowable bearing pressure")?.verified).toBe(false); expect(made.notes.join(" ")).toMatch(/not found in the report text/);
    const scan = mergeReadings({ ...local, bearing: null, evidence: [], notes: [] }, soil, [""]);
    expect(scan.checked).toBe(false); expect(scan.notes.join(" ")).toMatch(/read the pictures/);
  });
  it("keeps the text reading when Claude disagrees, and rejects files that are not ground reports", () => {
    const local = readSoilText([page]), differ = mergeReadings(local, { ...soil, bearing: 250 }, [page]);
    expect(differ.bearing).toBe(180); expect(differ.notes.join(" ")).toMatch(/differs/);
    expect(mergeReadings({ ...local, bearing: null, evidence: [], notes: [] }, { ...soil, isGroundReport: false }, [page]).notes.join(" ")).toMatch(/does not look like a ground investigation report/);
  });});
