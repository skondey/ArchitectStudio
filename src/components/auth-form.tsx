"use client";
// One form for login, sign-up and password reset.
import Link from "next/link";
import { useActionState, useState } from "react";
import { checkCode, forgotPassword, logIn, resendCode, setPassword, signUp } from "@/lib/auth-actions";

const KINDS = {
  login: { action: logIn, title: "Log in", button: "Log in", email: true, password: "current-password" },
  signup: { action: signUp, title: "Create your account", button: "Create account", email: true, password: "new-password" },
  forgot: { action: forgotPassword, title: "Reset your password", button: "Send me a code", email: true, password: "" },
  reset: { action: setPassword, title: "Choose a new password", button: "Save password", email: false, password: "new-password" },
} as const;
export function AuthForm({ kind, next, notice }: { kind: keyof typeof KINDS; next?: string; notice?: string }) {
  const k = KINDS[kind], [state, act, busy] = useActionState(k.action, { message: "", ok: false });
  const [email, setEmail] = useState("");
  if (state.code) return <CodeForm email={state.code.email} kind={state.code.kind} notice={state.message} />;
  return (
    <div className="card col wide">
      <div className="col tight"><h1 style={{ fontSize: 28 }}>{k.title}</h1>{kind === "login" && <p className="muted">Describe your building. Shape your vision.</p>}</div>
      {notice && !state.message && <p className="note warn">{notice}</p>}
      <div role="status">{state.message && <p className={`note ${state.ok ? "good" : "bad"} wrap`}>{state.message}</p>}</div>
      {!(state.ok) && <form action={act} className="col">
        {next && <input type="hidden" name="next" value={next} />}
        {kind === "signup" && <label className="field"><span>Your name</span><input name="name" autoComplete="name" required maxLength={80} /></label>}
        {k.email && <label className="field"><span>Email</span><input name="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>}
        {k.password && <label className="field"><span>Password</span><input name="password" type="password" autoComplete={k.password} required minLength={kind === "login" ? undefined : 10} maxLength={72} />{kind !== "login" && <span className="small muted" style={{ fontWeight: 400 }}>At least 10 letters, numbers or symbols.</span>}</label>}
        <button className="btn go" disabled={busy}>{busy ? "Please wait…" : k.button}</button>
      </form>}
      <div className="row small">
        {kind === "login" ? <><Link href="/signup">Create an account</Link><Link href="/forgot" className="push">Forgot your password?</Link></> : kind !== "reset" && <><Link href="/login">Back to log in</Link>{kind === "signup" && <Link href="/verify" className="push">I have a code</Link>}</>}
      </div>
    </div>
  );
}

/** Where the person types the code from their email. */
export function CodeForm({ email: first = "", kind, notice }: { email?: string; kind: "signup" | "recovery"; notice?: string }) {
  const [state, act, busy] = useActionState(checkCode, { message: "", ok: false }), [again, resend, sending] = useActionState(resendCode, { message: "", ok: false }), [email, setEmail] = useState(first), [last, setLast] = useState<"check" | "again">("check"), shown = last === "again" ? again : state;
  return <div className="card col wide">
    <h1 style={{ fontSize: 28 }}>Check your email</h1>
    <div role="status">{(shown.message || notice) && <p className={`note ${shown.message ? (shown.ok ? "good" : "bad") : "good"} wrap`}>{shown.message || notice}</p>}</div>
    <form action={act} onSubmit={() => setLast("check")} className="col"><input type="hidden" name="kind" value={kind} />
      {first ? <input type="hidden" name="email" value={email} /> : <label className="field"><span>Email</span><input name="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>}
      <label className="field"><span>6-digit code</span><input name="code" className="code" inputMode="numeric" autoComplete="one-time-code" required maxLength={12} /></label>
      <button className="btn go" disabled={busy}>{busy ? "Please wait…" : "Continue"}</button></form>
    <p className="small muted">No email after a few minutes? Look in your spam or junk folder. If it is there, mark it as not spam so the next one reaches your inbox. If your email has a link and no code, open the link.</p>
    <form action={resend} onSubmit={() => setLast("again")} className="row small"><input type="hidden" name="email" value={email} /><input type="hidden" name="kind" value={kind} /><button className="btn quiet" disabled={sending || !email}>{sending ? "Sending…" : "Send a new code"}</button><Link href="/login" className="push">Back to log in</Link></form>
  </div>;
}
