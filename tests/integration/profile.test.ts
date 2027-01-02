// Profile security, run against the local database as different people, the way an
// attacker could. No email is sent: accounts come from the admin API and email-change
// codes from its link generator.
import { execSync } from "node:child_process";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { exportAccount } from "@/lib/account-export";
import { templateBrief } from "@/model/templates";
import { emptySite } from "@/model/schema";

const run = Date.now().toString(36), brief = templateBrief("house", 2), site = emptySite(), PASSWORD = "long-password-1";
let url = "", key = "", admin: SupabaseClient; const users: Record<string, { c: SupabaseClient; id: string; email: string }> = {}; const extra: string[] = [];
const opts = { auth: { persistSession: false } };
const PNG = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82]);
async function person(n: string) {
  const email = `${n}-${run}@example.test`, { data, error } = await admin.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true, user_metadata: { name: n } }); if (error) throw error; extra.push(data.user.id);
  const c = createClient(url, key, opts), s = await c.auth.signInWithPassword({ email, password: PASSWORD }); if (s.error) throw s.error;
  return (users[n] = { c, id: data.user.id, email });
}
const png = (type = "image/png") => new Blob([PNG], { type });
/** Runs SQL inside a transaction that is always rolled back, so nothing it changes survives. */
function sql(body: string) {
  const text = `begin;\n${body}\nrollback;\n`;
  return execSync("docker exec -i supabase_db_ArchitectStudio psql -U postgres -d postgres -X -q 2>&1", { input: text, encoding: "utf8" });
}
beforeAll(async () => {
  const env = execSync("npx --no-install supabase status -o env", { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }), get = (k: string) => new RegExp(`^${k}="?([^"\\r\\n]+)`, "m").exec(env)![1];
  url = get("API_URL"); key = get("PUBLISHABLE_KEY"); if (!/127\.0\.0\.1|localhost/.test(url)) throw new Error("These tests run only on the local database.");
  admin = createClient(url, get("SECRET_KEY"), opts);
  for (const n of ["pa", "pb", "pc"]) await person(n);
}, 60000);
afterAll(async () => { for (const id of extra) await admin.auth.admin.deleteUser(id); });
const row = async (who: string) => (await admin.from("profiles").select("*").eq("user_id", users[who].id).single()).data!;

describe("profile rows", () => {
  it("starts with safe defaults", async () => {
    expect(await row("pa")).toMatchObject({ role: "user", paused: false, profession: "homeowner", company: "", phone: "", country: "", units: "auto", currency: "USD", avatar_path: null });
  });
  it("lets a person read only their own profile", async () => {
    const mine = await users.pa.c.from("profiles").select("*"); expect(mine.data).toHaveLength(1); expect(mine.data![0].user_id).toBe(users.pa.id);
    expect((await users.pa.c.from("profiles").select("*").eq("user_id", users.pb.id)).data).toEqual([]);
    expect((await createClient(url, key, opts).from("profiles").select("*")).data ?? []).toEqual([]);
  });
  it("lets a person change their own details and nobody else's", async () => {
    const patch = { profession: "engineer", company: "Acme", phone: "+233 24 000 0000", country: "GH", city: "Kumasi", units: "metric", currency: "GHS" };
    expect((await users.pa.c.from("profiles").update(patch).eq("user_id", users.pa.id)).error).toBeNull(); expect(await row("pa")).toMatchObject(patch);
    const before = await row("pb"), hit = await users.pa.c.from("profiles").update({ name: "Hacked", company: "Evil", units: "imperial" }).eq("user_id", users.pb.id).select();
    expect(hit.data ?? []).toEqual([]); expect(await row("pb")).toEqual(before);
  });
  it("never lets a person set their own role or paused flag", async () => {
    const { c, id } = users.pb;
    for (const patch of [{ role: "admin" }, { paused: true }, { role: "admin", name: "Sneaky" }, { user_id: users.pc.id }, { created_at: "2000-01-01" }]) expect((await c.from("profiles").update(patch).eq("user_id", id)).error?.code).toBe("42501");
    expect((await c.from("profiles").insert({ user_id: id, role: "admin" })).error).toBeTruthy(); expect((await c.from("profiles").delete().eq("user_id", id).select()).data ?? []).toEqual([]);
    expect(await row("pb")).toMatchObject({ role: "user", paused: false, name: "pb" });
  });
  it("lets a profession label grant nothing", async () => {
    const { c, id } = users.pa; await c.from("profiles").update({ profession: "architect" }).eq("user_id", id);
    for (const [f, a] of [["admin_people", {}], ["admin_set_person", { p_user: id, p_role: "admin" }], ["make_admin", { p_email: users.pa.email }]] as const) expect((await c.rpc(f, a)).error?.code).toBe("42501");
    expect((await c.rpc("record_review", { p_revision: crypto.randomUUID(), p_discipline: "structure", p_decision: "approved_within_scope", p_scope: "Everything, as an engineer" })).error?.code).toBe("42501");
    expect((await c.from("profiles").update({ profession: "admin" }).eq("user_id", id)).error).toBeTruthy(); expect(await row("pa")).toMatchObject({ role: "user", profession: "architect" });
  });
  it("refuses values that break the rules, even from a direct call", async () => {
    const { c, id } = users.pa, bad = async (patch: object) => expect((await c.from("profiles").update(patch).eq("user_id", id)).error?.code).toBe("23514");
    await bad({ currency: "usd" }); await bad({ currency: "USDX" }); await bad({ country: "Ghana" }); await bad({ country: "gh" }); await bad({ units: "cubits" }); await bad({ profession: "wizard" });
    await bad({ company: "c".repeat(121) }); await bad({ phone: "1".repeat(41) }); await bad({ phone_alt: "1".repeat(41) }); await bad({ address_line: "a".repeat(121) }); await bad({ city: "a".repeat(121) }); await bad({ region: "a".repeat(121) }); await bad({ postal_code: "a".repeat(121) });
    await bad({ avatar_path: `${users.pb.id}/avatar-1.png` }); await bad({ avatar_path: "elsewhere.png" });
    expect((await c.from("profiles").update({ avatar_path: `${id}/avatar-1.png` }).eq("user_id", id)).error).toBeNull(); await c.from("profiles").update({ avatar_path: null }).eq("user_id", id);
  });
});

describe("profile pictures in storage", () => {
  it("is a private bucket with a 4 MB limit and three image types", async () => {
    const { data } = await admin.storage.getBucket("avatars"); expect(data).toMatchObject({ public: false, file_size_limit: 4194304 }); expect([...(data!.allowed_mime_types ?? [])].sort()).toEqual(["image/jpeg", "image/png", "image/webp"]);
  });
  it("lets a person write, read and delete only inside their own folder", async () => {
    const mine = `${users.pa.id}/avatar-test.png`, theirs = `${users.pb.id}/avatar-test.png`, { pa, pb, pc } = users;
    expect((await pa.c.storage.from("avatars").upload(mine, png())).error).toBeNull();
    expect((await pa.c.storage.from("avatars").upload(theirs, png())).error).toBeTruthy();
    expect((await pa.c.storage.from("avatars").upload(`loose-${run}.png`, png())).error).toBeTruthy();
    // A path that climbs out of the folder is either refused or lands in the caller\u0027s own folder. It never reaches another person\u0027s.
    await pa.c.storage.from("avatars").upload(`${pb.id}/../${pa.id}/x.png`, png()); expect((await admin.storage.from("avatars").list(pb.id)).data?.map((o) => o.name) ?? []).not.toContain("x.png"); await admin.storage.from("avatars").remove([`${pa.id}/x.png`]);
    expect((await pb.c.storage.from("avatars").upload(theirs, png())).error).toBeNull();
    expect((await pa.c.storage.from("avatars").download(mine)).error).toBeNull();
    expect((await pc.c.storage.from("avatars").download(mine)).error).toBeTruthy(); expect((await pa.c.storage.from("avatars").download(theirs)).error).toBeTruthy();
    expect((await createClient(url, key, opts).storage.from("avatars").download(mine)).error).toBeTruthy();
    expect((await pa.c.storage.from("avatars").list(pb.id)).data ?? []).toEqual([]);
    await pa.c.storage.from("avatars").remove([theirs]); expect((await pb.c.storage.from("avatars").download(theirs)).error).toBeNull();
    await pc.c.storage.from("avatars").remove([mine]); expect((await pa.c.storage.from("avatars").download(mine)).error).toBeNull();
    expect((await pa.c.storage.from("avatars").remove([mine])).error).toBeNull(); expect((await pa.c.storage.from("avatars").download(mine)).error).toBeTruthy();
    await pb.c.storage.from("avatars").remove([theirs]);
  });
  it("refuses other file types and files over 4 MB", async () => {
    const { c, id } = users.pa;
    expect((await c.storage.from("avatars").upload(`${id}/notes.txt`, new Blob(["hello"], { type: "text/plain" }))).error).toBeTruthy();
    expect((await c.storage.from("avatars").upload(`${id}/page.svg`, new Blob(["<svg/>"], { type: "image/svg+xml" }))).error).toBeTruthy();
    expect((await c.storage.from("avatars").upload(`${id}/big.png`, new Blob([new Uint8Array(4 * 1024 * 1024 + 1)], { type: "image/png" }))).error).toBeTruthy();
  });
});

describe("deleting an account", () => {
  it("is refused for visitors", async () => {
    expect((await createClient(url, key, opts).rpc("delete_my_account")).error).toBeTruthy(); expect((await createClient(url, key, opts).rpc("my_account_deletion_block")).error).toBeTruthy();
  });
  it("removes the person, their projects and what they wrote on other projects, and leaves everyone else alone", async () => {
    const x = await person("px"), y = users.pb;
    const own = (await x.c.rpc("create_project", { p_name: "X's house", p_brief: brief, p_site: site })).data as string, other = (await y.c.rpc("create_project", { p_name: "Y's house", p_brief: brief, p_site: site })).data as string;
    expect((await y.c.from("project_members").insert({ project_id: other, email: x.email, role: "editor" })).error).toBeNull();
    expect((await x.c.from("comments").insert({ project_id: own, body: "my own note" })).error).toBeNull(); expect((await x.c.from("comments").insert({ project_id: other, body: "note on Y's project" })).error).toBeNull(); expect((await y.c.from("comments").insert({ project_id: other, body: "Y's note" })).error).toBeNull();
    expect((await x.c.rpc("my_account_deletion_block")).data).toBeNull();
    expect((await x.c.rpc("delete_my_account")).error).toBeNull();
    expect((await admin.auth.admin.getUserById(x.id)).data.user).toBeNull(); expect((await admin.from("profiles").select("user_id").eq("user_id", x.id)).data).toEqual([]);
    expect((await admin.from("projects").select("id").eq("id", own)).data).toEqual([]); expect((await admin.from("comments").select("id").eq("project_id", own)).data).toEqual([]);
    expect((await admin.from("comments").select("body").eq("project_id", other)).data).toEqual([{ body: "Y's note" }]);
    expect((await admin.from("projects").select("id").eq("id", other)).data).toHaveLength(1); expect((await admin.from("designs").select("project_id").eq("project_id", own)).data).toEqual([]);
    expect((await admin.from("audit_events").select("action").eq("action", "account.deleted").contains("detail", { user: x.id })).data).toHaveLength(1);
    await y.c.from("projects").delete().eq("id", other);
  });
  it("refuses to delete the last admin, and allows it once another admin exists", () => {
    const id = users.pc.id, asCaller = `set local role authenticated; select set_config('request.jwt.claims', '{"sub":"${id}","role":"authenticated"}', true);`;
    const out = sql(`
      update public.profiles set role = 'user' where role = 'admin' and user_id <> '${id}';
      update public.profiles set role = 'admin', paused = false where user_id = '${id}';
      ${asCaller}
      select 'BLOCK=' || coalesce(public.my_account_deletion_block(), 'none');
      do $$ begin perform public.delete_my_account(); raise notice 'RESULT=deleted'; exception when others then raise notice 'RESULT=% %', sqlstate, sqlerrm; end $$;
    `);
    expect(out).toContain("BLOCK=You are the only admin"); expect(out).toMatch(/RESULT=P0403 You are the only admin/); expect(out).not.toContain("RESULT=deleted");
    const two = sql(`
      update public.profiles set role = 'user' where role = 'admin';
      update public.profiles set role = 'admin', paused = false where user_id = '${id}' or user_id = '${users.pa.id}';
      ${asCaller}
      select 'BLOCK=' || coalesce(public.my_account_deletion_block(), 'none');
      do $$ begin perform public.delete_my_account(); raise notice 'RESULT=deleted'; exception when others then raise notice 'RESULT=% %', sqlstate, sqlerrm; end $$;
    `);
    expect(two).toContain("BLOCK=none"); expect(two).toContain("RESULT=deleted");
  });
  it("did not change any real account while testing the last admin", async () => {
    expect((await admin.auth.admin.getUserById(users.pc.id)).data.user).not.toBeNull(); expect(await row("pc")).toMatchObject({ role: "user" });
  });
});

describe("changing an email address", () => {
  it("keeps the old address as the login until the new one is confirmed with a code", async () => {
    const z = await person("pz"), nw = `pz-new-${run}@example.test`;
    const toNew = await admin.auth.admin.generateLink({ type: "email_change_new", email: z.email, newEmail: nw }), toOld = await admin.auth.admin.generateLink({ type: "email_change_current", email: z.email, newEmail: nw });
    expect(toNew.error).toBeNull(); expect(toOld.error).toBeNull();
    const login = (email: string) => createClient(url, key, opts).auth.signInWithPassword({ email, password: PASSWORD });
    expect((await login(z.email)).error).toBeNull(); expect((await login(nw)).error).toBeTruthy();
    // The code sent to the new address, typed with the new address. The login does not move yet.
    const a = await z.c.auth.verifyOtp({ email: nw, token: toNew.data!.properties!.email_otp, type: "email_change" }); expect(a.error).toBeNull();
    expect((await z.c.auth.getUser()).data.user).toMatchObject({ email: z.email, new_email: nw }); expect((await login(z.email)).error).toBeNull(); expect((await login(nw)).error).toBeTruthy();
    // A wrong code changes nothing.
    expect((await z.c.auth.verifyOtp({ email: z.email, token: "000000", type: "email_change" })).error).toBeTruthy(); expect((await z.c.auth.getUser()).data.user?.email).toBe(z.email);
    // The code sent to the current address, typed with the current address, finishes the change.
    expect((await z.c.auth.verifyOtp({ email: z.email, token: toOld.data!.properties!.email_otp, type: "email_change" })).error).toBeNull();
    expect((await z.c.auth.getUser()).data.user?.email).toBe(nw); expect((await login(nw)).error).toBeNull(); expect((await login(z.email)).error).toBeTruthy();
  });
});

describe("data export", () => {
  it("contains only the caller's data", async () => {
    const { pa, pb } = users, mk = async (w: typeof pa, name: string) => (await w.c.rpc("create_project", { p_name: name, p_brief: brief, p_site: site })).data as string;
    const a = await mk(pa, "A export house"), b = await mk(pb, "B export house");
    await pa.c.from("project_members").insert({ project_id: a, email: pb.email, role: "editor" }); await pb.c.from("project_members").insert({ project_id: b, email: pa.email, role: "editor" });
    await pa.c.from("comments").insert([{ project_id: a, body: "A on A" }, { project_id: b, body: "A on B" }]); await pb.c.from("comments").insert([{ project_id: b, body: "B on B" }, { project_id: a, body: "B on A" }]);
    await pa.c.from("profiles").update({ company: "Export Co", phone: "+1 555 0100" }).eq("user_id", pa.id);
    const out = await exportAccount(pa.c, { id: pa.id, email: pa.email }), text = JSON.stringify(out);
    expect(out.projects.map((p) => p.name)).toEqual(["A export house"]); expect(out.projects[0].brief).toBeTruthy(); expect(out.projects[0].site).toBeTruthy(); expect(out.projects[0].revisions).toEqual([]);
    expect(out.comments.map((c) => c.body).sort()).toEqual(["A on A", "A on B"]); expect(out.profile).toMatchObject({ company: "Export Co", phone: "+1 555 0100", role: "user" });
    expect(text).not.toContain("B export house"); expect(text).not.toContain("B on A"); expect(text).not.toContain(pb.email); expect(text).not.toContain(pb.id); expect(text).not.toContain("avatar_path");
    expect(out.account.email).toBe(pa.email); expect(out.notIncluded.length).toBeGreaterThan(3);
    const theirs = await exportAccount(pb.c, { id: pb.id, email: pb.email }); expect(theirs.projects.map((p) => p.name)).toEqual(["B export house"]); expect(JSON.stringify(theirs)).not.toContain("A export house");
    await pa.c.from("projects").delete().eq("id", a); await pb.c.from("projects").delete().eq("id", b);
  });
});
