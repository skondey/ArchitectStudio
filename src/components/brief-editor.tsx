"use client";
// Step 2: describe the building in words, then check and correct the brief.
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { askBrief, saveBrief } from "@/lib/actions";
import { FLOOR_CHOICES, LIMITS, SPACE_CATEGORIES, type Brief, type Space } from "@/model/schema";
import { SAVE_TEXT, useSaver } from "./use-saver";

const CATEGORY: Record<Space["category"], string> = { dwelling: "Whole flat", living: "Living", sleeping: "Sleeping", wet: "Bathroom or toilet", kitchen: "Kitchen", work: "Work", teaching: "Teaching", care: "Health care", assembly: "Gathering", retail: "Shop", service: "Service", storage: "Storage", parking: "Parking", outdoor: "Outdoor", circulation: "Hall or passage", flexible: "Other" };
const FLOOR: Record<Space["floor"], string> = { any: "Any floor", ground: "Ground floor", upper: "Upper floors", top: "Top floor", every: "Every floor", basement: "Basement" };

/** Plain list of what would change if the user accepts the assistant's brief. */
export function briefChanges(a: Brief, b: Brief): string[] {
  const out: string[] = [];
  if (a.typeLabel !== b.typeLabel) out.push(`Building: ${a.typeLabel} → ${b.typeLabel}`);
  if (a.storeys !== b.storeys) out.push(`Storeys: ${a.storeys} → ${b.storeys}`);
  if (a.basements !== b.basements) out.push(`Basements: ${a.basements} → ${b.basements}`);
  if (a.roof !== b.roof) out.push(`Roof: ${a.roof} → ${b.roof}`);
  const total = (x: Brief) => { const m = new Map<string, number[]>(); for (const s of x.spaces) { const v = m.get(s.name) ?? [0, s.area]; m.set(s.name, [v[0] + s.count, s.area]); } return m; };
  const A = total(a), B = total(b);
  for (const [n, [c, ar]] of B) { const o = A.get(n); if (!o) out.push(`Add ${c} × ${n}, ${ar} m² each`); else if (o[0] !== c || o[1] !== ar) out.push(`${n}: ${o[0]} of ${o[1]} m² → ${c} of ${ar} m²`); }
  for (const [n, [c]] of A) if (!B.has(n)) out.push(`Remove ${c} × ${n}`);
  return out;
}

export function BriefEditor({ id, version, initial, canEdit, blank, demo }: { id: string; version: number; initial: Brief; canEdit: boolean; blank: boolean; demo: boolean }) {
  const router = useRouter(), [brief, setBrief] = useState(initial), saver = useSaver<Brief>(version, (v, b) => saveBrief(id, v, b));
  const [messages, setMessages] = useState<{ me: boolean; text: string }[]>([]), [text, setText] = useState(""), [offer, setOffer] = useState<Brief | null>(null), [error, setError] = useState(""), [busy, start] = useTransition();
  const put = (b: Brief) => { setBrief(b); if (b.title.trim() && b.typeLabel.trim() && b.spaces.length && b.spaces.every((s) => s.name.trim())) saver.queue(b); };
  /** Any real change means the brief must be confirmed again. */
  const edit = (patch: Partial<Brief>) => put({ ...brief, confirmed: false, ...patch });
  const space = (sid: string, patch: Partial<Space>) => edit({ spaces: brief.spaces.map((s) => (s.id === sid ? { ...s, ...patch } : s)) });
  const send = () => start(async () => {
    const mine = text.trim(); if (!mine) return;
    setError(""); setMessages((m) => [...m, { me: true, text: mine }]);
    const r = await askBrief(id, mine, brief).catch(() => null);
    if (!r?.ok) { setError(r ? r.message : "No connection. Please try again."); return; }
    setText(""); setOffer(r.data.brief); setMessages((m) => [...m, { me: false, text: [r.data.reply, ...r.data.questions].join("\n\n") }]);
  });
  const open = brief.assumptions.filter((a) => !a.confirmed).length, changes = offer ? briefChanges(brief, offer) : [];
  const confirm = () => start(async () => { setError(""); put({ ...brief, confirmed: true }); if (await saver.flush()) router.push(`/p/${id}/site`); });
  const num = (v: string, lo: number, hi: number, whole = true) => { const n = Math.min(hi, Math.max(lo, Number(v) || lo)); return whole ? Math.round(n) : n; };
  return <div className="split">
    <section className="card col" aria-labelledby="chat"><div className="row"><h2 id="chat">Describe it in your own words</h2>{demo && <span className="chip needs_input">Demo mode</span>}</div>
      {demo && <p className="small muted">Demo mode picks out common words and numbers only. Add a Claude API key in the settings file for full understanding.</p>}
      {messages.length > 0 && <div className="chat" role="log" aria-label="Conversation" tabIndex={0}>{messages.map((m, i) => <p key={i} className={`msg ${m.me ? "me" : ""}`}><span className="sr">{m.me ? "You: " : "Assistant: "}</span>{m.text}</p>)}</div>}
      {offer && <div className="note col tight"><strong>Proposed changes</strong>{changes.length ? <ul style={{ paddingLeft: 18, maxHeight: 220, overflow: "auto" }}>{changes.map((c) => <li key={c}>{c}</li>)}</ul> : <p>No rooms change. Your notes and assumptions were updated.</p>}<div className="row"><button className="btn go" onClick={() => { put({ ...offer, title: blank && brief.title === "New project" ? offer.title : brief.title }); setOffer(null); }}>Use these changes</button><button className="btn" onClick={() => setOffer(null)}>Keep my brief</button></div></div>}
      <label className="field"><span>{messages.length ? "Add or correct something" : "What do you need?"}</span><textarea value={text} maxLength={4000} disabled={!canEdit} onChange={(e) => setText(e.target.value)} placeholder="Example: A two-storey house with four bedrooms, a home office, and a step-free bedroom downstairs for my mother." /></label>
      <div><button className="btn go" disabled={busy || !canEdit || text.trim().length < 2} onClick={send}>{busy ? "Reading…" : "Send"}</button></div>
      <div role="status">{error && <p className="note bad">{error}</p>}</div>
    </section>
    <section className="col" aria-labelledby="brief"><div className="row"><h2 id="brief">Your brief</h2><span className={`chip ${brief.confirmed ? "pass" : "needs_input"}`}>{brief.confirmed ? "Confirmed by you" : "Not confirmed"}</span><span role="status" className="small muted push">{SAVE_TEXT[saver.state]}</span></div>
      {saver.message && <p className="note bad" role="alert">{saver.message}</p>}
      <fieldset disabled={!canEdit || busy} className="col">
        <div className="card grid" style={{ "--min": "190px" } as React.CSSProperties}>
          <label className="field"><span>Project name</span><input value={brief.title} maxLength={80} onChange={(e) => put({ ...brief, title: e.target.value })} /></label>
          <label className="field"><span>Kind of building</span><input value={brief.typeLabel} maxLength={60} onChange={(e) => edit({ typeLabel: e.target.value })} /></label>
          <label className="field"><span>Storeys above ground</span><input type="number" min={1} max={LIMITS.storeys} value={brief.storeys} onChange={(e) => edit({ storeys: num(e.target.value, 1, LIMITS.storeys) })} /></label>
          <label className="field"><span>Basements</span><input type="number" min={0} max={LIMITS.basements} value={brief.basements} onChange={(e) => edit({ basements: num(e.target.value, 0, LIMITS.basements) })} /></label>
          <label className="field"><span>Roof</span><select value={brief.roof} onChange={(e) => edit({ roof: e.target.value as Brief["roof"] })}><option value="flat">Flat</option><option value="gable">Pitched, two sides</option><option value="hip">Pitched, four sides</option></select></label>
          <label className="field"><span>Stairs</span><select value={brief.stairs} onChange={(e) => edit({ stairs: Number(e.target.value) })}><option value={0}>Let the app choose</option><option value={1}>One stair</option><option value={2}>Two stairs</option></select></label>
          <label className="field"><span>Budget, if you have one</span><input value={brief.budget} maxLength={120} onChange={(e) => put({ ...brief, budget: e.target.value })} /></label>
          <label className="field" style={{ gridColumn: "1 / -1" }}><span>Wishes and priorities</span><textarea style={{ minHeight: 70 }} value={brief.priorities} maxLength={600} onChange={(e) => put({ ...brief, priorities: e.target.value })} /></label>
        </div>
        <div className="card flush"><h2>Rooms</h2><div className="scroll" tabIndex={0} role="region" aria-label="Rooms table"><table className="spaces"><thead><tr><th>Room</th><th>Use</th><th>How many</th><th>Size of each (m²)</th><th>Where</th><th>Step-free</th><th><span className="sr">Remove</span></th></tr></thead><tbody>{brief.spaces.map((s) => <tr key={s.id}>
          <td className="name"><input aria-label="Room name" value={s.name} maxLength={60} onChange={(e) => space(s.id, { name: e.target.value })} /></td>
          <td><select aria-label={`Use of ${s.name}`} style={{ minWidth: 150 }} value={s.category} onChange={(e) => space(s.id, { category: e.target.value as Space["category"], bedrooms: e.target.value === "dwelling" ? Math.max(1, s.bedrooms) : 0 })}>{SPACE_CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY[c]}</option>)}</select>{s.category === "dwelling" && <label className="field" style={{ marginTop: 5 }}><span>Bedrooms per flat</span><input type="number" min={0} max={5} value={s.bedrooms} onChange={(e) => space(s.id, { bedrooms: num(e.target.value, 0, 5) })} /></label>}</td>
          <td><input aria-label={`Number of ${s.name}`} type="number" min={1} max={LIMITS.roomsPerSpace} value={s.count} onChange={(e) => space(s.id, { count: num(e.target.value, 1, LIMITS.roomsPerSpace) })} /></td>
          <td><input aria-label={`Size of ${s.name} in square metres`} type="number" min={1.5} max={5000} step="0.5" defaultValue={s.area} key={s.area} onBlur={(e) => { const v = num(e.target.value, 1.5, 5000, false); if (v !== s.area) space(s.id, { area: v }); else e.target.value = String(v); }} /></td>
          <td><select aria-label={`Floor for ${s.name}`} style={{ minWidth: 130 }} value={s.floor} onChange={(e) => space(s.id, { floor: e.target.value as Space["floor"] })}>{FLOOR_CHOICES.map((c) => <option key={c} value={c}>{FLOOR[c]}</option>)}</select></td>
          <td><label className="check"><input type="checkbox" aria-label={`${s.name} must be step-free`} checked={s.stepFree} onChange={(e) => space(s.id, { stepFree: e.target.checked })} /></label></td>
          <td><button type="button" className="btn quiet danger" aria-label={`Remove ${s.name}`} disabled={brief.spaces.length < 2} onClick={() => edit({ spaces: brief.spaces.filter((x) => x.id !== s.id) })}>Remove</button></td>
        </tr>)}</tbody></table></div>
        <div style={{ padding: 12 }}><button type="button" className="btn" disabled={brief.spaces.length >= LIMITS.spaces} onClick={() => { const n = Math.max(0, ...brief.spaces.map((s) => Number(s.id.slice(1)) || 0)) + 1; edit({ spaces: [...brief.spaces, { id: `s${n}`, name: "New room", category: "flexible", count: 1, area: 12, floor: "any", stepFree: false, bedrooms: 0 }] }); }}>Add a room</button><span className="small muted" style={{ marginLeft: 12 }}>Halls, corridors, stairs and lifts are added for you.</span></div></div>
        {brief.assumptions.length > 0 && <div className="card col tight"><h2>Is this right?</h2><p className="muted">We assumed these. Tick each one that is correct, or remove it.</p><ul className="plain">{brief.assumptions.map((a) => <li key={a.id} className="row" style={{ flexWrap: "nowrap" }}><label className="check" style={{ flex: 1 }}><input type="checkbox" checked={a.confirmed} onChange={(e) => edit({ assumptions: brief.assumptions.map((x) => (x.id === a.id ? { ...x, confirmed: e.target.checked } : x)) })} /><span>{a.text}</span></label><button type="button" className="btn quiet" aria-label={`Remove: ${a.text}`} onClick={() => edit({ assumptions: brief.assumptions.filter((x) => x.id !== a.id) })}>Remove</button></li>)}</ul></div>}
        {brief.unsupported.length > 0 && <div className="note warn col tight"><strong>Not covered by the drawings</strong><ul style={{ paddingLeft: 18 }}>{brief.unsupported.map((u) => <li key={u}>{u}</li>)}</ul></div>}
        <div className="row"><button type="button" className="btn go" disabled={open > 0 || saver.state === "error"} onClick={confirm}>Confirm and add the site</button>{open > 0 && <span className="muted">{open} {open > 1 ? "assumptions" : "assumption"} left to check</span>}</div>
      </fieldset>
    </section>
  </div>;
}
