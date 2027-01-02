"use client";
// Change the email address: password check, then a code sent to the new address.
import { useActionState, useState } from "react";
import { changeEmail, verifyEmailChange } from "@/lib/profile-actions";
import { Message, SelectField, START, TextField, useValues } from "./fields";

export function EmailForm({ email, pending: serverPending }: { email: string; pending?: string }) {
  const [asked, ask, asking] = useActionState(changeEmail, START), [checked, check, checking] = useActionState(verifyEmailChange, START);
  const [open, setOpen] = useState(false), [last, setLast] = useState<"ask" | "check">("ask"), [v, on, set] = useValues({ email: "", password: "", code: "", which: "new" });
  const pending = last === "check" ? checked.pending : asked.pending ?? serverPending;
  return <div className="acct-row">
    <div className="acct-row-text">
      <h3>Email address</h3>
      <p className="wrap">{email}</p>
      <p className="acct-hint">This is the address you log in with. We keep it until you confirm a new one.</p>
      {pending && <p className="acct-note wrap">Waiting for a code for <strong>{pending}</strong>. Until you type it, you still log in with {email}.</p>}
    </div>
    <div className="acct-row-act"><button type="button" className="btn" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Close" : "Change email"}</button></div>
    {open && <div className="acct-row-wide">
      <form action={ask} onSubmit={() => { setLast("ask"); set((x) => ({ ...x, password: "" })); }} className="acct-form">
        <TextField label="New email address" name="email" type="email" autoComplete="email" required value={v.email} onChange={on("email")} maxLength={200} />
        <TextField label="Current password" name="password" type="password" autoComplete="current-password" required value={v.password} onChange={on("password")} maxLength={200} hint="We ask so that nobody using a device you left logged in can change your email." />
        <div className="acct-foot"><Message state={last === "ask" ? asked : START} busy={asking} /><button className="btn go" disabled={asking || !v.email || !v.password}>Send a code</button></div>
      </form>
      {pending && <form action={check} onSubmit={() => setLast("check")} className="acct-form">
        <input type="hidden" name="pending" value={pending} />
        <p className="acct-hint">Type the 6-digit code from the email. If a second email went to your current address, type that code too. Do them one at a time.</p>
        <SelectField label="The code was sent to" name="which" value={v.which} onChange={on("which")}>
          <option value="new">The new address: {pending}</option><option value="current">My current address: {email}</option>
        </SelectField>
        <TextField label="6-digit code" name="code" inputMode="numeric" autoComplete="one-time-code" required value={v.code} onChange={on("code")} maxLength={12} />
        <div className="acct-foot"><Message state={last === "check" ? checked : START} busy={checking} /><button className="btn go" disabled={checking || !v.code.trim()}>Confirm code</button></div>
      </form>}
    </div>}
  </div>;
}
