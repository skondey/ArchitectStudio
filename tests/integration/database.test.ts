// Talks straight to the local database API as different people, the way an
// attacker could, to prove that the security rules hold without the app.
import { execSync } from "node:child_process";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { runChecks } from "@/checks/run";
import { generateModel } from "@/model/generate";
import { emptySite } from "@/model/schema";
import { templateBrief } from "@/model/templates";

const brief = templateBrief("house", 2), model = generateModel(brief, "compact"), site = emptySite(), run = Date.now().toString(36);
let url = "", key = "", admin: SupabaseClient; const users: Record<string, { c: SupabaseClient; id: string; email: string }> = {}; let project = "";
beforeAll(async () => {
  const env = execSync("npx --no-install supabase status -o env", { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }), get = (k: string) => new RegExp(`^${k}="?([^"\\r\\n]+)`, "m").exec(env)![1];
  url = get("API_URL"); key = get("PUBLISHABLE_KEY"); if (!/127\.0\.0\.1|localhost/.test(url)) throw new Error("These tests run only on the local database.");
  const opts = { auth: { persistSession: false } }; admin = createClient(url, get("SECRET_KEY"), opts);
  for (const n of ["ann", "ben", "rev", "eve"]) { const email = `${n}-${run}@example.test`, { data, error } = await admin.auth.admin.createUser({ email, password: "long-password-1", email_confirm: true }); if (error) throw error; const c = createClient(url, key, opts); const s = await c.auth.signInWithPassword({ email, password: "long-password-1" }); if (s.error) throw s.error; users[n] = { c, id: data.user.id, email }; }
  const { data, error } = await users.ann.c.rpc("create_project", { p_name: "Ann's house", p_brief: brief, p_site: site }); if (error) throw error; project = data;
}, 60000);
afterAll(async () => { for (const u of Object.values(users)) await admin.auth.admin.deleteUser(u.id); });
const save = (who: string, version: number, extra = {}) => users[who].c.rpc("save_project", { p_project: project, p_version: version, ...extra });
const version = async () => (await users.ann.c.from("projects").select("version").eq("id", project).single()).data!.version as number;

describe("private projects", () => {
  it("hides everything from other users and visitors", async () => {
    await save("ann", 1, { p_model: model, p_label: "first", p_from_brief: true });
    for (const c of [users.eve.c, createClient(url, key, { auth: { persistSession: false } })]) for (const t of ["projects", "designs", "revisions", "comments", "files", "reviews", "project_members", "audit_events"]) { const { data } = await c.from(t).select("*"); expect(data ?? []).toEqual([]); }
  });
  it("refuses direct changes by other users", async () => {
    const { c } = users.eve, v = await version();
    expect((await save("eve", v, { p_patch: { name: "Stolen" } })).error?.code).toBe("42501");
    for (const [f, a] of [["move_design", { p_step: -1 }], ["create_revision", { p_note: "", p_checks: {} }]] as const) expect((await c.rpc(f, { p_project: project, p_version: v, ...a })).error?.code).toBe("42501");
    await c.from("projects").update({ name: "Stolen" }).eq("id", project); await c.from("projects").delete().eq("id", project);
    expect((await c.from("comments").insert({ project_id: project, body: "hi" })).error).toBeTruthy(); expect((await c.from("project_members").insert({ project_id: project, email: users.eve.email, role: "editor" })).error).toBeTruthy();
    expect((await c.storage.from("project-files").upload(`${project}/${crypto.randomUUID()}.png`, new Blob(["x"], { type: "image/png" }))).error).toBeTruthy();
    expect((await users.ann.c.from("projects").select("name").eq("id", project).single()).data!.name).toBe("Ann's house");
  });
  it("keeps files private to the project", async () => {
    const path = `${project}/${crypto.randomUUID()}.png`; expect((await users.ann.c.storage.from("project-files").upload(path, new Blob([new Uint8Array([137, 80, 78, 71])], { type: "image/png" }))).error).toBeNull();
    expect((await users.eve.c.storage.from("project-files").download(path)).error).toBeTruthy(); expect((await users.ann.c.storage.from("project-files").download(path)).error).toBeNull(); await users.ann.c.storage.from("project-files").remove([path]);
  });
});
describe("saving", () => {
  it("refuses a save made from an old version", async () => { const v = await version(); expect((await save("ann", v, { p_patch: { name: "Ann's house" } })).data).toBe(v + 1); expect((await save("ann", v, { p_patch: { name: "Old tab" } })).error?.code).toBe("P0409"); });
  it("allows only one of two saves sent at the same moment", async () => { const v = await version(), r = await Promise.all([1, 2, 3].map(() => save("ann", v, { p_patch: { status: "active" } }))); expect(r.filter((x) => !x.error)).toHaveLength(1); });
  it("undoes and redoes a design, and drops redo after a new change", async () => {
    const { c } = users.ann, head = async () => (await c.from("projects").select("head").eq("id", project).single()).data!.head, step = async (n: number) => c.rpc("move_design", { p_project: project, p_version: await version(), p_step: n });
    await save("ann", await version(), { p_model: { ...model, roof: "flat" }, p_label: "roof" }); expect(await head()).toBe(2); await step(-1); expect(await head()).toBe(1); await step(1); expect(await head()).toBe(2); await step(-1); await save("ann", await version(), { p_model: model, p_label: "other" }); expect((await step(1)).error?.code).toBe("P0404");
  });
});
describe("sharing, revisions and reviews", () => {
  it("lets viewers look but not change", async () => {
    await users.ann.c.from("project_members").insert([{ project_id: project, email: users.ben.email, role: "viewer" }, { project_id: project, email: users.rev.email, role: "reviewer" }]);
    expect((await users.ben.c.from("projects").select("id")).data).toHaveLength(1); expect((await save("ben", await version(), { p_patch: { name: "x" } })).error?.code).toBe("42501"); expect((await users.ben.c.from("project_members").update({ role: "editor" }).eq("email", users.ben.email).select()).data ?? []).toEqual([]);
  });
  it("never changes a saved revision", async () => {
    const { c } = users.ann; expect((await c.rpc("create_revision", { p_project: project, p_version: await version(), p_note: "one", p_checks: runChecks(model, brief, site) })).data).toBe(1);
    const before = (await c.from("revisions").select("*").single()).data; await c.from("revisions").update({ note: "changed" }).eq("project_id", project); await c.from("revisions").delete().eq("project_id", project); await save("ann", await version(), { p_model: { ...model, roof: "hip" }, p_patch: { name: "Later" } });
    expect((await c.from("revisions").select("*").single()).data).toEqual(before);
  });
  it("accepts reviews only from verified, invited reviewers in their own field", async () => {
    const rev = (await users.ann.c.from("revisions").select("id").single()).data!.id, review = (who: string, d: string) => users[who].c.rpc("record_review", { p_revision: rev, p_discipline: d, p_decision: "approved_within_scope", p_scope: "Ground floor plan only" });
    for (const who of ["ann", "ben", "eve", "rev"]) expect((await review(who, "structure")).error?.code).toBe("42501");
    expect((await users.rev.c.from("reviewer_credentials").insert({ user_id: users.rev.id, discipline: "structure", licence_reference: "fake", verified_by: "me", expires_at: "2099-01-01" })).error).toBeTruthy(); expect((await users.rev.c.from("reviews").insert({ project_id: project, revision_id: rev, discipline: "structure", decision: "approved_within_scope", scope: "All of it really", reviewer_email: "x", licence_reference: "x" })).error).toBeTruthy();
    expect((await admin.from("reviewer_credentials").insert({ user_id: users.rev.id, discipline: "structure", licence_reference: "TEST-1", verified_by: "test", expires_at: "2099-01-01" })).error).toBeNull();
    expect((await review("rev", "fire_access")).error?.code).toBe("42501"); expect((await review("rev", "structure")).error).toBeNull();
  });
  it("counts AI requests", async () => { expect((await users.ben.c.rpc("use_ai_call", { p_limit: 1 })).data).toBe(true); expect((await users.ben.c.rpc("use_ai_call", { p_limit: 1 })).data).toBe(false); });
});
describe("accounts and admins", () => {
  const profile = async (who: string) => (await admin.from("profiles").select("role,paused,name").eq("user_id", users[who].id).single()).data!;
  it("starts everyone as a user, whatever the browser sends", async () => {
    const email = `sly-${run}@example.test`, { data, error } = await admin.auth.admin.generateLink({ type: "signup", email, password: "long-password-1", options: { data: { name: "Sly", role: "admin" } } }); if (error) throw error;
    const c = createClient(url, key, { auth: { persistSession: false } }), v = await c.auth.verifyOtp({ email, token: data.properties.email_otp, type: "signup" }); if (v.error) throw v.error; users.sly = { c, id: data.user!.id, email };
    expect(await profile("sly")).toEqual({ role: "user", paused: false, name: "Sly" });
  });
  it("lets people change their name but never their role", async () => {
    const { c, id } = users.eve; expect((await c.from("profiles").update({ name: "Eve" }).eq("user_id", id)).error).toBeNull(); expect((await c.from("profiles").update({ role: "admin" }).eq("user_id", id)).error).toBeTruthy(); expect((await c.from("profiles").insert({ user_id: id, role: "admin" })).error).toBeTruthy();
    expect(await profile("eve")).toEqual({ role: "user", paused: false, name: "Eve" }); expect((await c.from("profiles").select("*")).data).toHaveLength(1);
    for (const [f, a] of [["admin_people", {}], ["admin_set_person", { p_user: id, p_role: "admin" }], ["make_admin", { p_email: users.eve.email }]] as const) { expect((await c.rpc(f, a)).error?.code).toBe("42501"); expect((await createClient(url, key).rpc(f, a)).error).toBeTruthy(); }
  });
  it("lets an admin manage accounts but not open designs", async () => {
    expect((await admin.rpc("make_admin", { p_email: "nobody@example.test" })).data).toBe(false); expect((await admin.rpc("make_admin", { p_email: users.rev.email })).data).toBe(true);
    const { c } = users.eve; expect((await admin.rpc("make_admin", { p_email: users.eve.email })).data).toBe(true);
    const list = await c.rpc("admin_people", { p_search: run }); expect(list.data!.length).toBe(5); expect(list.data![0].email).toContain(run); for (const t of ["projects", "designs", "revisions", "files", "comments"]) expect((await c.from(t).select("*")).data ?? []).toEqual([]);
    expect((await c.rpc("admin_set_person", { p_user: users.eve.id, p_paused: true })).error?.code).toBe("P0403");
    expect((await c.rpc("admin_set_person", { p_user: users.rev.id, p_role: "user" })).error).toBeNull(); expect((await users.rev.c.rpc("admin_people", {})).error?.code).toBe("42501");
  });
  it("stops a paused person at once and lets them back in", async () => {
    const { c } = users.eve, v = await version(); expect((await c.rpc("admin_set_person", { p_user: users.ann.id, p_paused: true })).error).toBeNull();
    for (const t of ["projects", "designs", "comments", "files"]) expect((await users.ann.c.from(t).select("*")).data ?? []).toEqual([]); expect((await save("ann", v)).error?.code).toBe("42501"); expect((await users.ann.c.rpc("create_project", { p_name: "x", p_brief: brief, p_site: site })).error?.code).toBe("42501"); expect((await users.ann.c.rpc("use_ai_call", { p_limit: 5 })).data).toBe(false);
    await users.ann.c.from("projects").delete().eq("id", project); expect((await c.rpc("admin_set_person", { p_user: users.ann.id, p_paused: false })).error).toBeNull(); expect((await users.ann.c.from("projects").select("id").eq("id", project)).data).toHaveLength(1);
  });
});
