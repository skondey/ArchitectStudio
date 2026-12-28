"use client";
// Forms for comments, people and professional reviews.
import { useState, useTransition } from "react";
import { addComment, addMember, recordReview, removeMember, setCommentStatus, type Result } from "@/lib/actions";

function useRun() {
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null), [busy, start] = useTransition();
  const run = (fn: () => Promise<Result>, text: string) => start(async () => { const r = await fn().catch(() => null); setNote(r?.ok ? { ok: true, text } : { ok: false, text: r ? r.message : "No connection. Please try again." }); });
  return { busy, run, status: <div role="status">{note && <p className={`note ${note.ok ? "good" : "bad"}`}>{note.text}</p>}</div> };
}
export function CommentForm({ id, objects, picked }: { id: string; objects: [string, string][]; picked: string }) {
  const { busy, run, status } = useRun();
  return <form className="card col" action={(f) => run(() => addComment(id, { body: String(f.get("body")), objectId: String(f.get("object")), assignee: String(f.get("assignee")), blocking: f.get("blocking") === "on" }), "Comment added.")}><h2>Add a comment</h2><label className="field"><span>About</span><select name="object" defaultValue={picked}><option value="">The whole project</option>{objects.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label><label className="field"><span>Comment</span><textarea name="body" required maxLength={2000} /></label><label className="field"><span>Who should answer?</span><input name="assignee" maxLength={80} /></label><label className="check"><input type="checkbox" name="blocking" />This must be solved before going further</label><div><button className="btn go" disabled={busy}>Add comment</button></div>{status}</form>;
}
export function CommentStatus({ id, commentId, resolved }: { id: string; commentId: string; resolved: boolean }) {
  const { busy, run, status } = useRun();
  return <><button className="btn" disabled={busy} onClick={() => run(() => setCommentStatus(id, commentId, resolved ? "open" : "resolved"), "Updated.")}>{resolved ? "Open again" : "Mark as solved"}</button>{status}</>;
}
export function People({ id, people, owner }: { id: string; people: { email: string; role: string }[]; owner: boolean }) {
  const { busy, run, status } = useRun();
  return <section className="card col"><h2>People</h2><p className="muted">They need an ArchitectStudio account with the same email. No invitation email is sent, so tell them yourself.</p>{people.length > 0 && <ul className="plain">{people.map((m) => <li key={m.email} className="row"><span className="wrap">{m.email}</span><span className="chip not_checked">{{ viewer: "Can view", editor: "Can edit", reviewer: "Can review" }[m.role]}</span>{owner && <button className="btn quiet danger push" disabled={busy} aria-label={`Remove ${m.email}`} onClick={() => run(() => removeMember(id, m.email), "Removed.")}>Remove</button>}</li>)}</ul>}
    {owner && <form className="col tight" action={(f) => run(() => addMember(id, String(f.get("email")), String(f.get("role"))), "Added.")}><label className="field"><span>Email</span><input name="email" type="email" required maxLength={200} /></label><label className="field"><span>They can</span><select name="role"><option value="viewer">View</option><option value="editor">Edit</option><option value="reviewer">Review, if their licence is verified</option></select></label><div><button className="btn" disabled={busy}>Add person</button></div></form>}{status}</section>;
}
export function ReviewForm({ id, revisions, disciplines }: { id: string; revisions: { id: string; number: number }[]; disciplines: [string, string][] }) {
  const { busy, run, status } = useRun();
  return <form className="col" action={(f) => run(() => recordReview(id, { revisionId: String(f.get("revision")), discipline: String(f.get("discipline")), decision: String(f.get("decision")), scope: String(f.get("scope")) }), "Review recorded. It cannot be edited.")}><h3>Record your review</h3><label className="field"><span>Revision</span><select name="revision">{revisions.map((r) => <option key={r.id} value={r.id}>Revision {r.number}</option>)}</select></label><label className="field"><span>Your verified discipline</span><select name="discipline">{disciplines.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label><label className="field"><span>Decision</span><select name="decision"><option value="changes_needed">Changes needed</option><option value="approved_within_scope">Approved within the scope below</option></select></label><label className="field"><span>Exactly what you reviewed</span><textarea name="scope" required minLength={10} maxLength={2000} /></label><div><button className="btn go" disabled={busy}>Record review</button></div>{status}</form>;
}
