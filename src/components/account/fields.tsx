"use client";
// Labelled form controls and the message line shared by the account forms.
import { useId, useState, type ChangeEvent, type ReactNode } from "react";
import type { ProfileState } from "@/lib/profile-actions";

export const START: ProfileState = { message: "", ok: false };

/** Keeps what a person typed, so an error never wipes it. */
export function useValues<T extends Record<string, string>>(initial: T) {
  const [values, set] = useState(initial);
  const on = (k: keyof T) => (e: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => set((v) => ({ ...v, [k]: e.target.value }));
  return [values, on, set] as const;
}

/** The answer from the server. It shows only what the server returned, never a guess. */
export function Message({ state, busy }: { state: { message: string; ok: boolean }; busy?: boolean }) {
  return <div className="acct-msg">
    <div role="status" aria-live="polite">{busy ? <p className="acct-wait">Please wait…</p> : state.message && state.ok ? <p className="acct-ok wrap">{state.message}</p> : null}</div>
    <div role="alert">{!busy && state.message && !state.ok ? <p className="acct-bad wrap">{state.message}</p> : null}</div>
  </div>;
}

interface Common { label: string; hint?: string; optional?: boolean }
export function TextField({ label, hint, optional, ...input }: Common & { name: string; value: string; onChange: (e: ChangeEvent<HTMLInputElement>) => void; type?: string; autoComplete?: string; maxLength?: number; minLength?: number; required?: boolean; inputMode?: "tel" | "email" | "numeric" | "text" | "url"; readOnly?: boolean }) {
  const id = useId(), hid = `${id}-h`;
  return <div className="acct-field"><label htmlFor={id}>{label}{optional && <span className="acct-opt"> (optional)</span>}</label><input id={id} aria-describedby={hint ? hid : undefined} {...input} />{hint && <p id={hid} className="acct-hint">{hint}</p>}</div>;
}
export function SelectField({ label, hint, name, value, onChange, children, autoComplete }: Common & { name: string; value: string; onChange: (e: ChangeEvent<HTMLSelectElement>) => void; children: ReactNode; autoComplete?: string }) {
  const id = useId(), hid = `${id}-h`;
  return <div className="acct-field"><label htmlFor={id}>{label}</label><select id={id} name={name} value={value} onChange={onChange} autoComplete={autoComplete} aria-describedby={hint ? hid : undefined}>{children}</select>{hint && <p id={hid} className="acct-hint">{hint}</p>}</div>;
}
