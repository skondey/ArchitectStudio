// Step 2: the brief.
import { aiReady } from "@/ai/claude";
import { BriefEditor } from "@/components/brief-editor";
import { PageHead } from "@/components/ui";
import { loadProject } from "@/lib/projects";
export const metadata = { title: "Describe needs" };
export default async function Describe({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ new?: string }> }) { const p = await loadProject((await params).id); return <main id="main" className="main"><PageHead title="Tell us what you need">Write it in your own words, then check the brief. Drawings are made only after you confirm it.</PageHead><BriefEditor id={p.id} version={p.version} initial={p.brief} canEdit={p.canEdit} blank={Boolean((await searchParams).new)} demo={!aiReady()} /></main>; }
