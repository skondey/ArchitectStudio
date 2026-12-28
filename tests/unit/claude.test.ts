// Tests the Claude adapter with fake network replies. No real request is sent.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AiError, claudeBrief, claudeEdits } from "@/ai/claude";
import { generateModel } from "@/model/generate";
import { templateBrief } from "@/model/templates";

const good = { reply: "A clinic.", questions: [], title: "Clinic", buildingType: "clinic", typeLabel: "Maternity clinic", storeys: 99, basements: 0, roof: "flat", budget: "", priorities: "", spaces: [{ name: "Ward", category: "care", count: 3, area: 40, floor: "ground", stepFree: true, bedrooms: 0 }], assumptions: ["One ward per floor"], unsupported: [] };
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
  it("refuses edits that name rooms that do not exist", async () => { const m = generateModel(templateBrief("house", 1), "compact"); reply(() => answer(JSON.stringify({ reply: "Done", edits: [{ type: "removeRoom", roomId: "R999" }] }))); await expect(claudeEdits("remove it", m, "L0")).rejects.toThrow(); });
});
