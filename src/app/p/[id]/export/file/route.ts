// Downloads the drawing set or data for the draft or for one saved revision.
import type { NextRequest } from "next/server";
import { runChecks } from "@/checks/run";
import { RULESET_VERSION, SOURCES } from "@/checks/registry";
import { OPENING_HEAD, ROOM_HEAD, schedules } from "@/drawings/drawings";
import { drawingSet, type ExportInfo } from "@/drawings/pdf";
import { DISCIPLINES, readProject, revisionChecks } from "@/lib/projects";
import { currentUser, db } from "@/lib/supabase/server";
import { briefSchema, modelSchema, siteSchema } from "@/model/schema";

export const maxDuration = 60;
const no = (status: number, message: string) => new Response(message, { status, headers: { "content-type": "text/plain; charset=utf-8" } });
/** Stops spreadsheet programs from running a cell as a formula. */
const cell = (s: string) => `"${(/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s) ? `'${s}` : s).replaceAll('"', '""')}"`;

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await currentUser())) return no(401, "Please log in.");
  const { id } = await params, q = request.nextUrl.searchParams, format = q.get("format"), rev = q.get("rev");
  const p = await readProject(id); if (!p) return no(404, "This project could not be found.");
  let info: ExportInfo;
  if (rev) {
    if (!/^\d{1,6}$/.test(rev)) return no(400, "That revision does not exist.");
    const client = await db();
    const { data: r } = await client.from("revisions").select("*").eq("project_id", id).eq("number", Number(rev)).maybeSingle();
    if (!r) return no(404, "That revision does not exist.");
    const { data: reviews } = await client.from("reviews").select("*").eq("revision_id", r.id).order("created_at");
    info = { name: r.name, revision: `Revision ${r.number}`, date: r.created_at.slice(0, 10), stage: "Concept", brief: briefSchema.parse(r.brief), site: siteSchema.parse(r.site), model: modelSchema.parse(r.model), checks: revisionChecks(r),
      reviews: (reviews ?? []).map((v) => ({ discipline: DISCIPLINES[v.discipline as keyof typeof DISCIPLINES], decision: v.decision === "approved_within_scope" ? "Approved within scope" : "Changes needed", scope: v.scope, reviewer: v.reviewer_email, date: v.created_at.slice(0, 10) })) };
  } else {
    if (!p.model) return no(409, "Choose a layout first.");
    info = { name: p.name, revision: `Working draft ${p.version}`, date: p.updatedAt.slice(0, 10), stage: "Concept", brief: p.brief, site: p.site, model: p.model, checks: runChecks(p.model, p.brief, p.site), reviews: [] };
  }
  const base = `${info.name} ${info.revision}`.replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-").slice(0, 80) || "design";
  const send = (body: BodyInit, type: string, name: string) => new Response(body, { headers: { "content-type": type, "content-disposition": `attachment; filename="${name}"`, "cache-control": "private, no-store", "x-content-type-options": "nosniff" } });
  if (format === "pdf") return send(new Uint8Array(await drawingSet(info)), "application/pdf", `${base}.pdf`);
  if (format === "rooms" || format === "openings") {
    const s = schedules(info.model), head = format === "rooms" ? ROOM_HEAD : OPENING_HEAD;
    return send(`\uFEFF${[head, ...s[format]].map((r) => r.map(cell).join(",")).join("\r\n")}\r\n`, "text/csv; charset=utf-8", `${base}-${format}.csv`);
  }
  if (format === "json") return send(JSON.stringify({ format: "architectstudio.project", formatVersion: 1, warning: "Concept only. Not reviewed for construction.", units: "metres", origin: "North-west corner of the building. x is east, y is south.", ...info, ruleset: RULESET_VERSION, sources: SOURCES }, null, 1), "application/json", `${base}.json`);
  return no(400, "Choose pdf, rooms, openings or json.");
}
