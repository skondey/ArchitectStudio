"use client";
// Rename, duplicate, archive and delete buttons on a project card.
import { useRef, useState, useTransition } from "react";
import { deleteProject, duplicateProject, renameProject, setArchived, type Result } from "@/lib/actions";

export function ProjectActions({ id, name, version, archived, owner }: { id: string; name: string; version: number; archived: boolean; owner: boolean }) {
  const [busy, start] = useTransition(), [error, setError] = useState(""), del = useRef<HTMLDialogElement>(null), ren = useRef<HTMLDialogElement>(null);
  const run = (fn: () => Promise<Result<unknown>>, then?: () => void) => start(async () => { setError(""); const r = await fn(); if (!r.ok) setError(r.message); else then?.(); });
  return <div className="col tight">
    <div className="row" style={{ gap: 2, marginLeft: -8 }}>
      {owner && <button className="btn quiet" disabled={busy} onClick={() => ren.current?.showModal()} aria-label={`Rename ${name}`}>Rename</button>}
      <button className="btn quiet" disabled={busy} onClick={() => run(() => duplicateProject(id))} aria-label={`Duplicate ${name}`}>Duplicate</button>
      {owner && <button className="btn quiet" disabled={busy} onClick={() => run(() => setArchived(id, version, !archived))} aria-label={`${archived ? "Restore" : "Archive"} ${name}`}>{archived ? "Restore" : "Archive"}</button>}
      {owner && <button className="btn quiet danger" disabled={busy} onClick={() => del.current?.showModal()} aria-label={`Delete ${name}`}>Delete</button>}
    </div>
    <div role="status">{error && <p className="note bad small">{error}</p>}</div>
    <dialog ref={del} aria-labelledby={`d${id}`}><div className="col"><h2 id={`d${id}`} className="wrap">Delete “{name}”?</h2><p>This removes the project, its files, comments and saved revisions for everyone. It cannot be undone.</p><div className="row"><button className="btn" autoFocus onClick={() => del.current?.close()}>Keep project</button><button className="btn danger" disabled={busy} onClick={() => run(() => deleteProject(id), () => del.current?.close())}>{busy ? "Deleting…" : "Delete for good"}</button></div></div></dialog>
    <dialog ref={ren} aria-labelledby={`r${id}`}><form className="col" action={(f) => run(() => renameProject(id, version, String(f.get("name"))), () => ren.current?.close())}><h2 id={`r${id}`}>Rename project</h2><label className="field"><span>Name</span><input name="name" defaultValue={name} maxLength={80} required /></label><div className="row"><button type="button" className="btn" onClick={() => ren.current?.close()}>Cancel</button><button className="btn go" disabled={busy}>Save name</button></div></form></dialog>
  </div>;
}
