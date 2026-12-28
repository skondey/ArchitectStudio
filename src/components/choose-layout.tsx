"use client";
// Button that makes the chosen layout the current design.
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { chooseLayout } from "@/lib/actions";
export function ChooseLayout({ id, version, kind, name, replaces, disabled }: { id: string; version: number; kind: string; name: string; replaces: boolean; disabled: boolean }) {
  const router = useRouter(), [error, setError] = useState(""), [busy, start] = useTransition();
  return <div className="col tight"><button className="btn go" disabled={busy || disabled} onClick={() => { if (!replaces || window.confirm("This replaces your current design, including your own changes. You can undo it in the next step.")) start(async () => { const r = await chooseLayout(id, version, kind); if (r.ok) router.push(`/p/${id}/studio`); else setError(r.message); }); }}>{busy ? "Drawing…" : `Choose ${name.toLowerCase()}`}</button><div role="status">{error && <p className="note bad">{error}</p>}</div></div>;
}
