"use client";
// Change the password. The current password is checked first.
import Link from "next/link";
import { useActionState, useState } from "react";
import { changePassword } from "@/lib/profile-actions";
import { PASSWORD_MAX, PASSWORD_MIN } from "@/lib/profile-rules";
import { Message, START, TextField, useValues } from "./fields";

export function PasswordForm() {
  const [state, act, busy] = useActionState(changePassword, START), [open, setOpen] = useState(false), [v, on, set] = useValues({ current: "", next: "", again: "" });
  return <div className="acct-row">
    <div className="acct-row-text"><h3>Password</h3><p className="acct-hint">Use at least {PASSWORD_MIN} letters, numbers or symbols. Changing it logs out your other devices.</p></div>
    <div className="acct-row-act"><button type="button" className="btn" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Close" : "Change password"}</button></div>
    {open && <form action={act} onSubmit={() => set({ current: "", next: "", again: "" })} className="acct-form acct-row-wide">
      <TextField label="Current password" name="current" type="password" autoComplete="current-password" required value={v.current} onChange={on("current")} maxLength={200} />
      <div className="acct-two">
        <TextField label="New password" name="next" type="password" autoComplete="new-password" required minLength={PASSWORD_MIN} maxLength={PASSWORD_MAX} value={v.next} onChange={on("next")} hint={`${PASSWORD_MIN} to ${PASSWORD_MAX} characters.`} />
        <TextField label="New password again" name="again" type="password" autoComplete="new-password" required minLength={PASSWORD_MIN} maxLength={PASSWORD_MAX} value={v.again} onChange={on("again")} />
      </div>
      <p className="acct-hint">Forgot your current password? <Link href="/forgot">Ask for a reset code</Link> by email instead.</p>
      <div className="acct-foot"><Message state={state} busy={busy} /><button className="btn go" disabled={busy || !v.current || !v.next || !v.again}>Change password</button></div>
    </form>}
  </div>;
}
