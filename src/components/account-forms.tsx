"use client";
// Small forms for a person's own name and for the admin page.
import { useActionState, useState } from "react";
import { changePerson, saveName } from "@/lib/auth-actions";

const START = { message: "", ok: false };
export function NameForm({ name }: { name: string }) {
  const [state, act, busy] = useActionState(saveName, START), [value, setValue] = useState(name);
  return <form action={act} className="col tight"><label className="field"><span>Your name</span><input name="name" autoComplete="name" required maxLength={80} value={value} onChange={(e) => setValue(e.target.value)} /></label><div className="row"><button className="btn" disabled={busy || !value.trim() || value === name}>Save name</button><span role="status" className="small">{state.message}</span></div></form>;
}
export function PersonActions({ user, label, role, paused, self }: { user: string; label: string; role: string; paused: boolean; self: boolean }) {
  const [state, act, busy] = useActionState(changePerson, START), [sure, setSure] = useState<string | null>(null);
  const options: [string, string][] = [role === "admin" ? ["user", "Make a user"] : ["admin", "Make an admin"], ...(self ? [] : [paused ? ["resume", "Unpause"] : ["pause", "Pause"]] as [string, string][])];
  return <form action={act} onSubmit={() => setSure(null)} className="col tight"><input type="hidden" name="user" value={user} />
    {sure ? <div className="row" style={{ gap: 6 }}><span className="small">{{ admin: "Let them manage every account?", user: "Remove their admin rights?", pause: "Stop them using the app?", resume: "Let them back in?" }[sure]}</span><button className="btn slim go" name="change" value={sure} disabled={busy}>Yes</button><button type="button" className="btn slim" onClick={() => setSure(null)}>No</button></div>
      : <div className="row" style={{ gap: 6 }}>{options.map(([c, t]) => <button key={c} type="button" className="btn slim" disabled={busy} aria-label={`${t}: ${label}`} onClick={() => setSure(c)}>{t}</button>)}</div>}
    <span role="status" className={`small${state.message && !state.ok ? " bad-text" : ""}`}>{state.message}</span></form>;
}
