// Collects one person's own data for download. It reads through the person's own
// database connection, so the database security rules decide what can be seen.
import type { SupabaseClient } from "@supabase/supabase-js";
import { PROFILE_COLUMNS } from "./profile-rules";

export const EXPORT_NOT_INCLUDED = [
  "Uploaded files (site surveys, ground reports, drawings and photos). They stay in private storage and are not part of this download.",
  "Your profile picture.",
  "Older saved designs in each project. Only the current design is included.",
  "The full content of saved revisions. Only their number, name, note, stage and date are listed.",
  "Projects other people shared with you, and comments other people wrote.",
  "Your password and sign-in sessions. These are never exported.",
  "Usage counts and the audit log kept for running the service.",
];

/** Reads every page, because one request returns at most 1000 rows. */
async function all<T>(read: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await read(from, from + 999); if (error) throw new Error("The data could not be read.");
    rows.push(...(data ?? [])); if ((data?.length ?? 0) < 1000) return rows;
  }
}

export async function exportAccount(client: SupabaseClient, user: { id: string; email?: string | null }, now = new Date()) {
  const { data: profile, error } = await client.from("profiles").select(PROFILE_COLUMNS).eq("user_id", user.id).maybeSingle();
  if (error || !profile) throw new Error("The profile could not be read.");
  const { avatar_path: picture, ...rest } = profile as Record<string, unknown>;
  const projects = await all((a, b) => client.from("projects").select("id,name,status,stage,brief,site,head,version,created_at,updated_at").eq("owner_id", user.id).order("created_at").order("id").range(a, b));
  const ids = projects.map((p) => p.id as string);
  const designs = ids.length ? await all((a, b) => client.from("designs").select("project_id,seq,model,label,created_at").in("project_id", ids).order("project_id").order("seq").range(a, b)) : [];
  const revisions = ids.length ? await all((a, b) => client.from("revisions").select("project_id,number,name,note,stage,created_at").in("project_id", ids).order("project_id").order("number").range(a, b)) : [];
  const comments = await all((a, b) => client.from("comments").select("id,project_id,object_id,body,assignee,status,created_at").eq("author_id", user.id).order("created_at").order("id").range(a, b));
  return {
    format: "architectstudio.account-export", formatVersion: 1, exportedAt: now.toISOString(),
    account: { email: user.email ?? null, hasPicture: Boolean(picture) },
    profile: rest,
    projects: projects.map((p) => {
      const d = designs.filter((x) => x.project_id === p.id), current = d.find((x) => x.seq === p.head);
      return { id: p.id, name: p.name, status: p.status, stage: p.stage, createdAt: p.created_at, updatedAt: p.updated_at, brief: p.brief, site: p.site, model: current?.model ?? null, modelLabel: current?.label ?? null,
        revisions: revisions.filter((r) => r.project_id === p.id).map((r) => ({ number: r.number, name: r.name, note: r.note, stage: r.stage, createdAt: r.created_at })) };
    }),
    comments: comments.map((c) => ({ id: c.id, projectId: c.project_id, object: c.object_id, body: c.body, assignee: c.assignee, status: c.status, createdAt: c.created_at })),
    notIncluded: EXPORT_NOT_INCLUDED,
  };
}
