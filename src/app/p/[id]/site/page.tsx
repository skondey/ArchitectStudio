// Step 3: the site.
import { SiteEditor } from "@/components/site-editor";
import { PageHead } from "@/components/ui";
import { loadProject } from "@/lib/projects";
import { db } from "@/lib/supabase/server";
export const metadata = { title: "Add site" };
export default async function SitePage({ params }: { params: Promise<{ id: string }> }) {
  const p = await loadProject((await params).id), client = await db();
  const { data: rows, error } = await client.from("files").select("id,name,kind,size,path").eq("project_id", p.id).order("created_at"); if (error) throw new Error("Files could not be loaded.");
  const { data: links } = rows.length ? await client.storage.from("project-files").createSignedUrls(rows.map((r) => r.path), 3600) : { data: [] };
  return <main id="main" className="main"><PageHead title="Where will it stand?">Add what you know. Anything missing is shown as missing, never guessed.</PageHead><SiteEditor id={p.id} version={p.version} initial={p.site} canEdit={p.canEdit} files={rows.map((r, i) => ({ id: r.id, name: r.name, kind: r.kind, size: r.size, url: links?.[i]?.signedUrl ?? null }))} /></main>;
}
