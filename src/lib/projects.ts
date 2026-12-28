// Reads projects for the logged-in user and checks stored data before use.
import "server-only";
import { notFound } from "next/navigation";
import { cache } from "react";
import { briefSchema, modelSchema, siteSchema, type Brief, type BuildingModel, type Site } from "@/model/schema";
import { RULESET_VERSION } from "@/checks/registry";
import { runChecks, type CheckReport } from "@/checks/run";
import { db, requireUser } from "./supabase/server";

export type Role = "owner" | "editor" | "viewer" | "reviewer";
export interface Project { id: string; name: string; status: "active" | "archived"; stage: string; brief: Brief; site: Site; model: BuildingModel | null; briefChanged: boolean; version: number; head: number | null; canUndo: boolean; canRedo: boolean; role: Role; canEdit: boolean; updatedAt: string }
export const isId = (s: string) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(s);

export async function readProject(id: string): Promise<Project | null> {
  if (!isId(id)) return null;
  const client = await db();
  const [{ data: p, error }, { data: role }, { data: seqs }] = await Promise.all([
    client.from("projects").select("*").eq("id", id).maybeSingle(),
    client.rpc("project_role", { p_project: id }),
    client.from("designs").select("seq").eq("project_id", id),
  ]);
  if (error) throw new Error("The project could not be loaded.");
  if (!p || !role) return null;
  let model: BuildingModel | null = null;
  if (p.head !== null) {
    const { data: d, error: e2 } = await client.from("designs").select("model").eq("project_id", id).eq("seq", p.head).single();
    if (e2) throw new Error("The design could not be loaded.");
    model = modelSchema.parse(d.model);
  }
  const has = (n: number) => (seqs ?? []).some((s) => s.seq === n);
  return {
    id, name: p.name, status: p.status, stage: p.stage, brief: { ...briefSchema.parse(p.brief), title: p.name }, site: siteSchema.parse(p.site), model, briefChanged: p.brief_changed, version: p.version, head: p.head,
    canUndo: p.head !== null && has(p.head - 1), canRedo: p.head !== null && has(p.head + 1), role: role as Role, canEdit: role === "owner" || role === "editor", updatedAt: p.updated_at,
  };
}
/** For pages: shows "not found" for projects that do not exist or are not shared with this user. */
export const loadProject = cache(async (id: string) => { await requireUser(); return (await readProject(id)) ?? notFound(); });

export const DISCIPLINES = { architecture: "Architecture", structure: "Structure", services: "Building services", fire_access: "Fire and access", geotechnical: "Ground" } as const;

/** Checks for a saved revision. Measured again from the saved data when the same
 *  rule set is still in use, so stored results cannot be quietly replaced. */
export function revisionChecks(r: { model: unknown; brief: unknown; site: unknown; checks: unknown }): CheckReport {
  const saved = r.checks as CheckReport;
  return saved?.ruleset === RULESET_VERSION ? runChecks(modelSchema.parse(r.model), briefSchema.parse(r.brief), siteSchema.parse(r.site)) : saved;
}
