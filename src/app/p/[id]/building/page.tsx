// Step 1 inside a project: change the building type or number of storeys.
import { buildingChoices } from "@/components/building-choices";
import { BuildingPicker } from "@/components/building-picker";
import { PageHead } from "@/components/ui";
import { loadProject } from "@/lib/projects";
export const metadata = { title: "Choose building" };
export default async function Building({ params }: { params: Promise<{ id: string }> }) { const p = await loadProject((await params).id); return <main id="main" className="main"><PageHead title="Choose building" /><BuildingPicker key={p.version} choices={buildingChoices()} project={{ id: p.id, version: p.version, type: p.brief.buildingType, storeys: p.brief.storeys, canEdit: p.canEdit }} /></main>; }
