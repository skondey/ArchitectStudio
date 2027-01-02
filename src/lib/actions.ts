"use server";
// Every change to a project goes through here. Inputs are checked again on the
// server, and the database refuses anything the user may not do.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { extractText, getDocumentProxy } from "unpdf";
import { AiError, aiReady, claudeBrief, claudeEdits, claudeSoil } from "@/ai/claude";
import { demoBrief, demoEdits, type BriefReply, type EditReply } from "@/ai/demo";
import { runChecks } from "@/checks/run";
import { mergeReadings, readSoilText, type AiSoil, type SoilFound } from "@/engineering/soil";
import { alternativeName, buildAlternative, parseKey } from "@/model/alternatives";
import { applyEdit, EditError, editSchema } from "@/model/edit";
import { generateModel, LAYOUTS } from "@/model/generate";
import { BUILDING_TYPES, briefSchema, emptySite, LIMITS, siteSchema, type Brief, type BuildingModel } from "@/model/schema";
import { isCountry } from "@/model/regions";
import { templateBrief } from "@/model/templates";
import { DISCIPLINES, isId, readProject } from "./projects";
import { currentUser, db } from "./supabase/server";

export type Result<T = undefined> = { ok: true; data: T } | { ok: false; code: "input" | "conflict" | "denied" | "error"; message: string };
const fail = (message: string, code: "input" | "conflict" | "denied" | "error" = "input") => ({ ok: false as const, code, message });
const done = <T>(data: T) => ({ ok: true as const, data });
const CONFLICT = "This project was changed in another tab or by someone else. Reload the page to see the latest version.";

/** Turns database errors into plain messages without exposing details. */
function dbFail(e: { code?: string; message: string }) {
  if (e.code === "P0409") return fail(CONFLICT, "conflict");
  if (e.code === "42501") return fail("You do not have permission to do that.", "denied");
  if (e.code?.startsWith("P04")) return fail(e.message);
  console.error("Database error", e.code);
  return fail("Something went wrong and nothing was saved. Please try again.", "error");
}
async function editable(id: string) {
  const p = await readProject(id);
  if (!p) return { error: fail("This project could not be found.", "denied") };
  if (!p.canEdit) return { error: fail("You can look at this project but not change it.", "denied") };
  return { p };
}
interface Save { id: string; version: number; patch?: Record<string, unknown>; model?: BuildingModel; label?: string; fromBrief?: boolean }
async function save({ id, version, patch = {}, model, label = "", fromBrief = false }: Save): Promise<Result<number>> {
  const { data, error } = await (await db()).rpc("save_project", { p_project: id, p_version: version, p_patch: patch, p_model: model ?? null, p_label: label, p_from_brief: fromBrief });
  if (error) return dbFail(error);
  revalidatePath(`/p/${id}`, "layout");
  return done(data as number);
}

// Projects ------------------------------------------------------------------
export async function createProject(type: Brief["buildingType"], storeys: number, blank = false, country = ""): Promise<Result> {
  if (!isCountry(country)) return fail("Choose a country from the list.");
  const t = z.enum(BUILDING_TYPES).safeParse(type), n = z.number().int().min(1).max(LIMITS.storeys).safeParse(storeys);
  if (!t.success || !n.success) return fail(`Choose a building type and between 1 and ${LIMITS.storeys} storeys.`);
  const brief = templateBrief(t.data, n.data, country);
  if (blank) brief.title = "New project";
  const { data, error } = await (await db()).rpc("create_project", { p_name: brief.title, p_brief: brief, p_site: { ...emptySite(), country } });
  if (error) return dbFail(error);
  redirect(`/p/${data}/describe${blank ? "?new=1" : ""}`);
}
export async function changeBuilding(id: string, version: number, type: Brief["buildingType"], storeys: number): Promise<Result<number>> {
  const t = z.enum(BUILDING_TYPES).safeParse(type), n = z.number().int().min(1).max(LIMITS.storeys).safeParse(storeys);
  if (!t.success || !n.success) return fail(`Choose a building type and between 1 and ${LIMITS.storeys} storeys.`);
  const { p, error } = await editable(id); if (error) return error;
  return save({ id, version, patch: { brief: { ...templateBrief(t.data, n.data, p.site.country), title: p.name } } });
}
export async function renameProject(id: string, version: number, name: string): Promise<Result<number>> {
  const n = z.string().trim().min(1).max(80).safeParse(name);
  if (!n.success) return fail("Use a name between 1 and 80 letters.");
  const r = await save({ id, version, patch: { name: n.data } }); revalidatePath("/projects"); return r;
}
export async function setArchived(id: string, version: number, archived: boolean): Promise<Result<number>> {
  const r = await save({ id, version, patch: { status: archived ? "archived" : "active" } }); revalidatePath("/projects"); return r;
}
export async function duplicateProject(id: string): Promise<Result> {
  const p = await readProject(id); if (!p) return fail("This project could not be found.", "denied");
  const client = await db(), name = `${p.name.slice(0, 73)} (copy)`;
  const { data, error } = await client.rpc("create_project", { p_name: name, p_brief: p.brief, p_site: p.site });
  if (error) return dbFail(error);
  if (p.model) { const r = await save({ id: data, version: 1, model: p.model, label: "Copied design", fromBrief: !p.briefChanged }); if (!r.ok) return r; }
  revalidatePath("/projects"); return done(undefined);
}
export async function deleteProject(id: string): Promise<Result> {
  const p = await readProject(id); if (!p || p.role !== "owner") return fail("Only the owner can delete a project.", "denied");
  const client = await db();
  const { data: files } = await client.from("files").select("path").eq("project_id", id);
  if (files?.length) { const { error } = await client.storage.from("project-files").remove(files.map((f) => f.path)); if (error) return fail("The project's files could not be deleted, so the project was kept. Please try again.", "error"); }
  const { error } = await client.from("projects").delete().eq("id", id);
  if (error) return dbFail(error);
  revalidatePath("/projects"); return done(undefined);
}

// Brief and site --------------------------------------------------------------
export async function saveBrief(id: string, version: number, brief: Brief): Promise<Result<number>> {
  const b = briefSchema.safeParse(brief); if (!b.success) return fail(b.error.issues[0].message);
  if (b.data.confirmed && b.data.assumptions.some((a) => !a.confirmed)) return fail("Check every assumption before you confirm the brief.");
  return save({ id, version, patch: { brief: b.data, name: b.data.title } });
}
export async function saveSite(id: string, version: number, site: unknown): Promise<Result<number>> {
  const s = siteSchema.safeParse(site); if (!s.success) return fail("Check the site details. Plot sizes must be more than zero.");
  return save({ id, version, patch: { site: s.data } });
}

// Design ----------------------------------------------------------------------
export async function chooseLayout(id: string, version: number, kind: string): Promise<Result<number>> {
  // Either one of the three plain kinds kept for older callers, or a key such as "compact.2.L" from the layouts page.
  const k = z.enum(LAYOUTS.map((l) => l.kind) as [BuildingModel["layout"], ...BuildingModel["layout"][]]).safeParse(kind), alt = k.success ? null : parseKey(typeof kind === "string" ? kind : "");
  if (!k.success && !alt) return fail("Choose a layout.");
  const { p, error } = await editable(id); if (error) return error;
  if (!p.brief.confirmed) return fail("Confirm your brief first.");
  if (p.version !== version) return fail(CONFLICT, "conflict");
  try {
    if (k.success) return await save({ id, version, model: generateModel(p.brief, k.data), label: `New ${LAYOUTS.find((l) => l.kind === k.data)!.name.toLowerCase()} layout`, fromBrief: true });
    const model = buildAlternative(p.brief, kind);
    return await save({ id, version, model, label: `New layout: ${alternativeName(p.brief, kind, model)}`.slice(0, 200), fromBrief: true });
  } catch (e) { return fail(e instanceof Error ? e.message : "That layout could not be made."); }
}
export async function applyEdits(id: string, version: number, edits: unknown): Promise<Result<{ version: number; model: BuildingModel }>> {
  const list = z.array(editSchema).min(1).max(60).safeParse(edits); if (!list.success) return fail("That change is not valid.");
  const { p, error } = await editable(id); if (error) return error;
  if (!p.model) return fail("Choose a layout first.");
  if (p.version !== version) return fail(CONFLICT, "conflict");
  try {
    let model = p.model; const labels: string[] = [];
    for (const e of list.data) { const r = applyEdit(model, e); model = r.model; labels.push(r.changes[0] ?? e.type); }
    const r = await save({ id, version, model, label: labels.join(" ") });
    return r.ok ? done({ version: r.data, model }) : r;
  } catch (e) { if (e instanceof EditError) return fail(e.message); throw e; }
}
export async function stepDesign(id: string, version: number, step: 1 | -1): Promise<Result<{ version: number; model: BuildingModel; canUndo: boolean; canRedo: boolean }>> {
  const { error } = await (await db()).rpc("move_design", { p_project: id, p_version: version, p_step: step === 1 ? 1 : -1 });
  if (error) return dbFail(error);
  const p = await readProject(id); if (!p?.model) return fail("The design could not be loaded.", "error");
  return done({ version: p.version, model: p.model, canUndo: p.canUndo, canRedo: p.canRedo });
}
export async function saveRevision(id: string, version: number, note: string): Promise<Result<number>> {
  const n = z.string().trim().max(300).safeParse(note); if (!n.success) return fail("Keep the note under 300 letters.");
  const { p, error } = await editable(id); if (error) return error;
  if (!p.model) return fail("Choose a layout first.");
  const { data, error: e } = await (await db()).rpc("create_revision", { p_project: id, p_version: version, p_note: n.data, p_checks: runChecks(p.model, p.brief, p.site) });
  if (e) return dbFail(e);
  revalidatePath(`/p/${id}`, "layout"); return done(data as number);
}

// Assistant ---------------------------------------------------------------------
const messageSchema = z.string().trim().min(2).max(4000);
async function allowance(): Promise<string | null> {
  const limit = Number(process.env.AI_DAILY_LIMIT ?? 60) || 60;
  const { data, error } = await (await db()).rpc("use_ai_call", { p_limit: limit });
  return error || !data ? `You have used today's ${limit} assistant requests. You can still edit everything by hand.` : null;
}
export async function askBrief(id: string, message: string, current: Brief): Promise<Result<BriefReply & { demo: boolean }>> {
  const m = messageSchema.safeParse(message), b = briefSchema.safeParse(current); if (!m.success || !b.success) return fail("Write between 2 and 4,000 letters.");
  const { p, error } = await editable(id); if (error) return error;
  if (!aiReady()) return done({ ...demoBrief(m.data, b.data, p.site.country), demo: true });
  const stop = await allowance(); if (stop) return fail(stop);
  try { return done({ ...(await claudeBrief(m.data, b.data)), demo: false }); } catch (e) { if (e instanceof AiError) return fail(e.message, "error"); throw e; }
}
export async function askEdit(id: string, message: string, levelId: string, selectedRoomId?: string | null): Promise<Result<EditReply & { demo: boolean }>> {
  const m = messageSchema.safeParse(message); if (!m.success) return fail("Write between 2 and 4,000 letters.");
  const { p, error } = await editable(id); if (error) return error;
  if (!p.model || !p.model.levels.some((l) => l.id === levelId)) return fail("That floor could not be found.");
  const picked = p.model.rooms.some((r) => r.id === selectedRoomId) ? selectedRoomId : null;
  if (!aiReady()) return done({ ...demoEdits(m.data, p.model, levelId, picked), demo: true });
  const stop = await allowance(); if (stop) return fail(stop);
  try { return done({ ...(await claudeEdits(m.data, p.model, levelId, picked)), demo: false }); } catch (e) { if (e instanceof AiError || e instanceof EditError) return fail(e.message, "error"); throw e; }
}

// Files -----------------------------------------------------------------------------
const SIGNATURES: Record<string, number[]> = { "application/pdf": [0x25, 0x50, 0x44, 0x46], "image/png": [0x89, 0x50, 0x4e, 0x47], "image/jpeg": [0xff, 0xd8, 0xff] };
/** Called after the browser uploads a file. Checks the real content, not just the name. */
export async function registerFile(id: string, file: { path: string; name: string; kind: string }): Promise<Result> {
  const f = z.object({ path: z.string().regex(/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(pdf|png|jpg)$/), name: z.string().trim().min(1).max(200), kind: z.enum(["survey", "ground", "drawing", "photo", "other"]) }).safeParse(file);
  if (!f.success || !f.data.path.startsWith(`${id}/`)) return fail("That file cannot be used.");
  const { error } = await editable(id); if (error) return error;
  const client = await db(), bucket = client.storage.from("project-files");
  const { data: blob, error: e } = await bucket.download(f.data.path);
  if (e || !blob) return fail("The upload did not finish. Please try again.", "error");
  const head = new Uint8Array(await blob.slice(0, 8).arrayBuffer());
  const mime = Object.keys(SIGNATURES).find((k) => SIGNATURES[k].every((v, i) => head[i] === v));
  if (!mime) { await bucket.remove([f.data.path]); return fail("That is not a real PDF, PNG or JPG file, so it was not kept."); }
  const { error: e2 } = await client.from("files").insert({ project_id: id, ...f.data, size: blob.size, mime });
  if (e2) { await bucket.remove([f.data.path]); return dbFail(e2); }
  revalidatePath(`/p/${id}/site`); return done(undefined);
}
export async function removeFile(id: string, fileId: string): Promise<Result> {
  const { error } = await editable(id); if (error) return error;
  const client = await db();
  const { data: f } = await client.from("files").select("path").eq("id", fileId).eq("project_id", id).maybeSingle(); if (!f) return fail("That file no longer exists.");
  const { error: e } = await client.storage.from("project-files").remove([f.path]); if (e) return fail("The file could not be deleted.", "error");
  const { error: e2 } = await client.from("files").delete().eq("id", fileId); if (e2) return dbFail(e2);
  revalidatePath(`/p/${id}/site`); return done(undefined);
}

/** Reads an uploaded ground report. Text is read here on the server. Claude is asked only when the user allowed it, and anything it returns must match the report's own words. */
export async function readSoilReport(id: string, fileId: string, useClaude: boolean): Promise<Result<SoilFound>> {
  if (!isId(id) || !z.uuid().safeParse(fileId).success) return fail("That file cannot be read.");
  const { error } = await editable(id); if (error) return error;
  const client = await db();
  const { data: f } = await client.from("files").select("path,mime,name").eq("id", fileId).eq("project_id", id).maybeSingle();
  if (!f) return fail("That file no longer exists.");
  const { data: blob, error: e } = await client.storage.from("project-files").download(f.path);
  if (e || !blob) return fail("The file could not be opened. Please try again.", "error");
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let pages: string[] = [];
  if (f.mime === "application/pdf") { try { pages = (await extractText(await getDocumentProxy(bytes.slice()), { mergePages: false })).text.slice(0, 120); } catch { pages = []; } }
  const hadText = pages.join("").trim().length > 200, notes: string[] = [];
  let ai: AiSoil | null = null;
  if (useClaude) {
    if (!aiReady()) notes.push("Reading with Claude needs an API key, so only the text reading was used.");
    else {
      const stop = await allowance(); if (stop) return fail(stop);
      try { ai = await claudeSoil(hadText ? { text: pages.map((p, i) => `--- page ${i + 1} ---\n${p}`).join("\n") } : { data: bytes, mime: f.mime }); }
      catch (err) { if (err instanceof AiError) notes.push(err.message); else throw err; }
    }
  }
  if (!hadText && !ai) notes.push("This file has no readable text. It may be a scan. Type the numbers in, or let Claude read it.");
  const merged = mergeReadings(readSoilText(pages), ai, pages);
  return done({ ...merged, notes: [...notes, ...merged.notes], hadText, usedClaude: !!ai, fileName: f.name });
}

// Comments, people and reviews ---------------------------------------------------------
export async function addComment(id: string, input: { body: string; objectId: string; assignee: string; blocking: boolean }): Promise<Result> {
  const c = z.object({ body: z.string().trim().min(1).max(2000), objectId: z.string().max(60), assignee: z.string().trim().max(80), blocking: z.boolean() }).safeParse(input);
  if (!c.success || !isId(id)) return fail("Write a comment of up to 2,000 letters.");
  const { error } = await (await db()).from("comments").insert({ project_id: id, body: c.data.body, object_id: c.data.objectId || null, assignee: c.data.assignee, status: c.data.blocking ? "blocking" : "open" });
  if (error) return dbFail(error);
  revalidatePath(`/p/${id}/review`); return done(undefined);
}
export async function setCommentStatus(id: string, commentId: string, status: "open" | "resolved"): Promise<Result> {
  if (!["open", "resolved"].includes(status)) return fail("Choose open or resolved.");
  const { data, error } = await (await db()).from("comments").update({ status }).eq("id", commentId).eq("project_id", id).select("id");
  if (error) return dbFail(error); if (!data.length) return fail("You cannot change that comment.", "denied");
  revalidatePath(`/p/${id}/review`); return done(undefined);
}
export async function addMember(id: string, email: string, role: string): Promise<Result> {
  const m = z.object({ email: z.email().max(200).transform((s) => s.toLowerCase()), role: z.enum(["viewer", "editor", "reviewer"]) }).safeParse({ email: email.trim(), role });
  if (!m.success) return fail("Enter a full email address.");
  if (m.data.email === (await currentUser())?.email?.toLowerCase()) return fail("You already own this project.");
  const { error } = await (await db()).from("project_members").insert({ project_id: id, ...m.data });
  if (error?.code === "23505") return fail("That person is already on this project."); if (error) return dbFail(error);
  revalidatePath(`/p/${id}/review`); return done(undefined);
}
export async function removeMember(id: string, email: string): Promise<Result> {
  const { data, error } = await (await db()).from("project_members").delete().eq("project_id", id).eq("email", email).select("email");
  if (error) return dbFail(error); if (!data.length) return fail("Only the owner can remove people.", "denied");
  revalidatePath(`/p/${id}/review`); return done(undefined);
}
export async function recordReview(id: string, input: { revisionId: string; discipline: string; decision: string; scope: string }): Promise<Result> {
  const r = z.object({ revisionId: z.uuid(), discipline: z.enum(Object.keys(DISCIPLINES) as [string, ...string[]]), decision: z.enum(["approved_within_scope", "changes_needed"]), scope: z.string().trim().min(10).max(2000) }).safeParse(input);
  if (!r.success) return fail("Describe what you reviewed in at least 10 letters.");
  const { error } = await (await db()).rpc("record_review", { p_revision: r.data.revisionId, p_discipline: r.data.discipline, p_decision: r.data.decision, p_scope: r.data.scope });
  if (error) return error.code === "42501" ? fail(error.message, "denied") : dbFail(error);
  revalidatePath(`/p/${id}/review`); return done(undefined);
}
