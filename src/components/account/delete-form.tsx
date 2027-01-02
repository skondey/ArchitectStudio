"use client";
// Permanent account deletion. The consequences are written out above the button.
import { useActionState } from "react";
import { deleteAccount } from "@/lib/profile-actions";
import { Message, START, TextField, useValues } from "./fields";

export function DeleteForm({ email }: { email: string }) {
  const [state, act, busy] = useActionState(deleteAccount, START), [v, on, set] = useValues({ email: "", password: "" });
  const ready = v.email.trim().toLowerCase() === email.toLowerCase() && v.password.length > 0;
  return <section className="acct-danger" aria-labelledby="acct-delete">
    <h3 id="acct-delete">Delete your account</h3>
    <p>This cannot be undone. If you continue:</p>
    <ul>
      <li>Every project you made is deleted, with its designs, saved revisions, comments and the files you or others uploaded to it.</li>
      <li>People you shared a project with lose access to it.</li>
      <li>Comments you wrote, and files you uploaded, on other people&apos;s projects are deleted. Those projects stay.</li>
      <li>Reviews you recorded on other people&apos;s projects stay as part of those projects&apos; record. They keep the email address you used, but no longer link to an account.</li>
      <li>Your profile, contact details and picture are deleted, and you are logged out on every device.</li>
      <li>Download your data first if you want a copy. We cannot restore an account afterwards.</li>
      <li>If you are the only admin, deletion is refused until you make someone else an admin.</li>
    </ul>
    <form action={act} onSubmit={() => set((x) => ({ ...x, password: "" }))} className="acct-form">
      <TextField label={`Type your email (${email}) to confirm`} name="email" type="email" autoComplete="off" required value={v.email} onChange={on("email")} maxLength={200} />
      <TextField label="Your password" name="password" type="password" autoComplete="current-password" required value={v.password} onChange={on("password")} maxLength={200} />
      <div className="acct-foot"><Message state={state} busy={busy} /><button className="btn danger" disabled={busy || !ready}>{busy ? "Deleting…" : "Delete my account permanently"}</button></div>
    </form>
  </section>;
}
