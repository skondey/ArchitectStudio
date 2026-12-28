// Step 5: the design studio.
import Link from "next/link";
import { aiReady } from "@/ai/claude";
import { Studio } from "@/components/studio";
import { PageHead } from "@/components/ui";
import { loadProject } from "@/lib/projects";
export const metadata = { title: "Refine design" };
export default async function StudioPage({ params }: { params: Promise<{ id: string }> }) {
  const p = await loadProject((await params).id);
  if (!p.model) return <NoDesign id={p.id} title="Refine design" />;
  return <Studio id={p.id} version={p.version} initial={p.model} brief={p.brief} site={p.site} canEdit={p.canEdit} undo={p.canUndo} redo={p.canRedo} demo={!aiReady()} briefChanged={p.briefChanged} />;
}
function NoDesign({ id, title }: { id: string; title: string }) { return <main id="main" className="main"><PageHead title={title} /><div className="card col"><h2>Choose a layout first</h2><p className="muted">The drawings appear here once you pick one.</p><div><Link className="btn go" href={`/p/${id}/layouts`}>Go to layouts</Link></div></div></main>; }
