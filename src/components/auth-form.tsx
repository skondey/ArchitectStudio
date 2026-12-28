"use client";
// One form for login, sign-up and password reset.
import Link from "next/link";
import { useActionState, useState } from "react";
import { forgotPassword, logIn, setPassword, signUp } from "@/lib/auth-actions";

const KINDS = {
  login: { action: logIn, title: "Log in", button: "Log in", email: true, password: "current-password" },
  signup: { action: signUp, title: "Create your account", button: "Create account", email: true, password: "new-password" },
  forgot: { action: forgotPassword, title: "Reset your password", button: "Send reset link", email: true, password: "" },
  reset: { action: setPassword, title: "Choose a new password", button: "Save password", email: false, password: "new-password" },
} as const;
export function AuthForm({ kind, next, notice }: { kind: keyof typeof KINDS; next?: string; notice?: string }) {
  const k = KINDS[kind], [state, act, busy] = useActionState(k.action, { message: "", ok: false });
  const [email, setEmail] = useState("");
  return (
    <div className="card col wide">
      <div className="col tight"><h1 style={{ fontSize: 28 }}>{k.title}</h1>{kind === "login" && <p className="muted">Describe your building. Shape your vision.</p>}</div>
      {notice && !state.message && <p className="note warn">{notice}</p>}
      <div role="status">{state.message && <p className={`note ${state.ok ? "good" : "bad"} wrap`}>{state.message}</p>}</div>
      {!(state.ok) && <form action={act} className="col">
        {next && <input type="hidden" name="next" value={next} />}
        {k.email && <label className="field"><span>Email</span><input name="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>}
        {k.password && <label className="field"><span>Password</span><input name="password" type="password" autoComplete={k.password} required minLength={kind === "login" ? undefined : 10} maxLength={72} />{kind !== "login" && <span className="small muted" style={{ fontWeight: 400 }}>At least 10 letters, numbers or symbols.</span>}</label>}
        <button className="btn go" disabled={busy}>{busy ? "Please wait…" : k.button}</button>
      </form>}
      <div className="row small">
        {kind === "login" ? <><Link href="/signup">Create an account</Link><Link href="/forgot" className="push">Forgot your password?</Link></> : kind !== "reset" && <Link href="/login">Back to log in</Link>}
      </div>
    </div>
  );
}
