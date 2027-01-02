// The front page sample, the graphite plan drawing, layers and SVG download.
import { describe, expect, it } from "vitest";
import { floorPlan } from "@/drawings/drawings";
import { drawingToSvg } from "@/drawings/svg";
import type { Layer } from "@/drawings/shapes";
import { contactHref } from "@/lib/contact";
import { sampleBrief, sampleDesigns, sampleProgram } from "@/lib/sample";
import { generateModel } from "@/model/generate";
import { templateBrief } from "@/model/templates";

const house = generateModel(templateBrief("house", 2), "compact", 0), ground = house.levels.find((l) => l.index === 0)!.id;

describe("front page sample", () => {
  it("has three different designs that keep the sample rooms", () => {
    const { alternatives } = sampleDesigns();
    expect(alternatives).toHaveLength(3);
    expect(new Set(alternatives.map((a) => a.key)).size).toBe(3);
    expect(sampleProgram(sampleBrief())).toBe("3 bedrooms, 2 bathrooms, a living room, a kitchen with dining, a toilet and a utility room");
    for (const a of alternatives) expect(a.model.rooms.filter((r) => r.category === "sleeping")).toHaveLength(3);
  });
  it("uses the notes page for Contact until an address is set", () => {
    const was = process.env.NEXT_PUBLIC_CONTACT_EMAIL;
    delete process.env.NEXT_PUBLIC_CONTACT_EMAIL; expect(contactHref()).toBe("/notes#contact");
    process.env.NEXT_PUBLIC_CONTACT_EMAIL = "hello@example.test"; expect(contactHref()).toBe("mailto:hello@example.test");
    if (was === undefined) delete process.env.NEXT_PUBLIC_CONTACT_EMAIL; else process.env.NEXT_PUBLIC_CONTACT_EMAIL = was;
  });
});

describe("graphite plan", () => {
  const plan = floorPlan(house, ground);
  it("draws walls as two graphite lines with a pale fill between them", () => {
    expect(plan.shapes.some((s) => s.t === "line" && s.stroke === "poche")).toBe(true);
    expect(plan.shapes.some((s) => s.t === "line" && s.stroke === "ink" && s.sw > 0.2)).toBe(true);
  });
  it("writes room names in capitals and a sheet line with the units and the concept warning", () => {
    const texts = plan.shapes.flatMap((s) => (s.t === "text" ? [s.text] : []));
    expect(texts.some((t) => /^A-10\d · .+ PLAN · DIMENSIONS IN METRES · CONCEPT, NOT FOR CONSTRUCTION$/.test(t))).toBe(true);
    expect(texts).toContain("LIVING ROOM");
    expect(floorPlan(house, ground, undefined, "imperial").shapes.some((s) => s.t === "text" && /FEET AND INCHES/.test(s.text))).toBe(true);
  });
  it("tags furniture, dimensions and labels so each can be switched off", () => {
    const seen = new Set<Layer>(); for (const s of plan.shapes) if ("layer" in s && s.layer) seen.add(s.layer);
    expect([...seen].sort()).toEqual(["dimensions", "furniture", "labels"]);
  });
  it("keeps the drawing inside its own frame, including the scale bar labels", () => {
    const low = Math.max(...plan.shapes.flatMap((s) => (s.t === "text" ? [s.y] : [])));
    expect(low).toBeLessThan(plan.y + plan.h);
  });
});

describe("SVG download", () => {
  const plan = floorPlan(house, ground);
  it("is a stand-alone SVG with a title, the paper colours and every shape", () => {
    const svg = drawingToSvg(plan);
    expect(svg.startsWith("<?xml")).toBe(true); expect(svg).toContain("<title>Ground floor plan</title>"); expect(svg).toContain("#292C28");
    expect(svg.match(/<(rect|line|polygon|path|text)\b/g)!.length).toBeGreaterThanOrEqual(plan.shapes.length);
  });
  it("can leave layers out, and escapes text", () => {
    expect(drawingToSvg(plan, ["furniture", "dimensions", "labels"]).length).toBeLessThan(drawingToSvg(plan).length);
    const svg = drawingToSvg({ ...plan, shapes: [{ t: "text", x: 0, y: 0, text: "A <b> & \"c\"", size: 1 }] });
    expect(svg).toContain("A &lt;b&gt; &amp; &quot;c&quot;");
  });
});