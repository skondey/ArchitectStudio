// Units and currency.
import type { FullProfile } from "@/lib/profile-data";
import { PreferencesForm } from "./preferences-form";

export function PreferencesSection({ p }: { p: FullProfile }) {
  return <PreferencesForm initial={{ units: p.units, currency: p.currency }} />;
}
