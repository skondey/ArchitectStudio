"use client";
// Choose, replace or remove the profile picture.
import { useActionState, useRef, useState, type ReactNode } from "react";
import { removeAvatar, uploadAvatar } from "@/lib/profile-actions";
import { Message, START } from "./fields";
import { prepareAvatar } from "./prepare-image";

export function AvatarForm({ picture, hasPicture }: { picture: ReactNode; hasPicture: boolean }) {
  const [up, upload, uploading] = useActionState(uploadAvatar, START), [down, remove, removing] = useActionState(removeAvatar, START);
  const input = useRef<HTMLInputElement>(null), [chosen, setChosen] = useState<{ name: string; note?: string; at: unknown } | null>(null), [problem, setProblem] = useState("");
  const [shown, setShown] = useState<"up" | "down">("up"), ready = chosen && chosen.at === up ? chosen : null;
  async function pick(files: FileList | null) {
    setChosen(null); setProblem(""); const f = files?.[0]; if (!f || !input.current) return;
    const r = await prepareAvatar(f);
    if (!r.file) { setProblem(r.error ?? "That picture could not be used."); input.current.value = ""; return; }
    if (r.file !== f) { const t = new DataTransfer(); t.items.add(r.file); input.current.files = t.files; }
    setChosen({ name: f.name, note: r.note, at: up });
  }
  return <div className="acct-avatar">
    <div className="acct-avatar-pic">{picture}</div>
    <div className="acct-avatar-side">
      <div className="acct-actions">
        <form action={upload} onSubmit={() => setShown("up")} className="acct-actions">
          <label className="btn acct-file">Choose picture<input ref={input} type="file" name="avatar" accept="image/png,image/jpeg,image/webp" onChange={(e) => void pick(e.target.files)} /></label>
          <button className="btn go" disabled={uploading || !ready}>{uploading ? "Saving…" : "Save picture"}</button>
        </form>
        <form action={remove} onSubmit={() => setShown("down")}><button className="btn" disabled={removing || !hasPicture}>{removing ? "Removing…" : "Remove picture"}</button></form>
      </div>
      <p className="acct-hint">PNG, JPEG or WebP, up to 4 MB, between 32 and 4096 pixels on each side. Only you can see your picture.</p>
      {ready && <p className="acct-hint wrap">Ready to save: {ready.name}. {ready.note}</p>}
      {problem && <div role="alert"><p className="acct-bad">{problem}</p></div>}
      <Message state={shown === "up" ? up : down} busy={uploading || removing} />
    </div>
  </div>;
}
