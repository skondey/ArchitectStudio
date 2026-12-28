"use client";
// Saves the current draft as a fixed revision from the export step.
import { useState, useTransition } from "react";
import { saveRevision } from "@/lib/actions";
import { RevisionForm } from "./studio";
export function SaveRevision({ id, version }: { id: string; version: number }) {
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null), [busy, start] = useTransition();
  return <div className="col"><RevisionForm busy={busy} onSave={(n) => start(async () => { const r = await saveRevision(id, version, n); setNote({ ok: r.ok, text: r.ok ? `Revision ${r.data} saved.` : r.message }); })} /><div role="status">{note && <p className={`note ${note.ok ? "good" : "bad"}`}>{note.text}</p>}</div></div>;
}
