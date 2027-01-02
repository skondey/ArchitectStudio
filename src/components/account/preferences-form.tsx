"use client";
// Units and currency.
import { useActionState } from "react";
import { saveProfile } from "@/lib/profile-actions";
import { CURRENCIES } from "@/lib/profile-rules";
import { Message, SelectField, START, useValues } from "./fields";

const UNITS = [
  ["auto", "Automatic", "Follow each project's country: feet and inches where that is usual, metres elsewhere."],
  ["metric", "Metric", "Metres and square metres."],
  ["imperial", "Imperial", "Feet, inches and square feet."],
] as const;
export function PreferencesForm({ initial }: { initial: { units: string; currency: string } }) {
  const [state, act, busy] = useActionState(saveProfile, START), [v, on] = useValues(initial);
  const dirty = v.units !== initial.units || v.currency !== initial.currency;
  return <form action={act} className="acct-form">
    <fieldset className="acct-choices"><legend>Units</legend>
      {UNITS.map(([value, label, about]) => <label key={value} className="acct-choice"><input type="radio" name="units" value={value} checked={v.units === value} onChange={on("units")} /><span><strong>{label}</strong><span className="acct-hint">{about}</span></span></label>)}
    </fieldset>
    <SelectField label="Currency" name="currency" value={v.currency} onChange={on("currency")}>
      {CURRENCIES.map(([code, name]) => <option key={code} value={code}>{code} · {name}</option>)}
    </SelectField>
    <p className="acct-note">These are saved on your account. They never change the geometry, location or currency of a project you already have.</p>
    <div className="acct-foot"><Message state={state} busy={busy} /><button className="btn go" disabled={busy || !dirty}>Save preferences</button></div>
  </form>;
}
