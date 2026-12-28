// Opens a project where the user left off.
import { redirect } from "next/navigation";
import { loadProject } from "@/lib/projects";
export default async function Resume({ params }: { params: Promise<{ id: string }> }) { const p = await loadProject((await params).id); redirect(`/p/${p.id}/${p.model ? "studio" : p.brief.confirmed ? "site" : "describe"}`); }
