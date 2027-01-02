// Step 1 for a new project.
import { buildingChoices } from "@/components/building-choices";
import { BuildingPicker } from "@/components/building-picker";
import { AppHeader } from "@/components/app-header";
import { PageHead } from "@/components/ui";
import { currentProfile, requireUser } from "@/lib/supabase/server";
export const metadata = { title: "Choose a building" };
export default async function New() { await requireUser(); return <><AppHeader admin={(await currentProfile())?.role === "admin"} /><main id="main" className="main"><PageHead title="What would you like to build?">You can change everything later.</PageHead><BuildingPicker choices={buildingChoices()} /></main></>; }
