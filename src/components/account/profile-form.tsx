"use client";
// Name, profession and company.
import { useActionState } from "react";
import { saveProfile } from "@/lib/profile-actions";
import { PROFESSIONS } from "@/lib/profile-rules";
import { Message, SelectField, START, TextField, useValues } from "./fields";

export function ProfileForm({ initial }: { initial: { name: string; profession: string; company: string } }) {
  const [state, act, busy] = useActionState(saveProfile, START), [v, on] = useValues(initial);
  const dirty = v.name !== initial.name || v.profession !== initial.profession || v.company !== initial.company;
  return <form action={act} className="acct-form">
    <TextField label="Full name" name="name" value={v.name} onChange={on("name")} autoComplete="name" required maxLength={80} />
    <div className="acct-two">
      <SelectField label="I am designing as a…" name="profession" value={v.profession} onChange={on("profession")} hint="This only describes you. It gives you no review, approval or admin rights.">
        {PROFESSIONS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
      </SelectField>
      <TextField label="Company" optional name="company" value={v.company} onChange={on("company")} autoComplete="organization" maxLength={120} />
    </div>
    <div className="acct-foot"><Message state={state} busy={busy} /><button className="btn go" disabled={busy || !dirty || !v.name.trim()}>Save profile</button></div>
  </form>;
}
