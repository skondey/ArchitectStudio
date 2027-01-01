"use client";
// The same plan in five styles, each with its front, side and back.
import { useMemo } from "react";
import { elevation } from "@/drawings/drawings";
import { STYLE_IDS, STYLES, type StyleId } from "@/model/catalog";
import { applyEdit } from "@/model/edit";
import type { BuildingModel } from "@/model/schema";
import type { Units } from "@/model/units";
import { DrawingView } from "./ui";

const SIDES = [["S", "Front"], ["E", "Side"], ["N", "Back"]] as const;
export function StyleBoard({ m, units, canEdit, onPick }: { m: BuildingModel; units: Units; canEdit: boolean; onPick: (s: StyleId) => void }) {
  const rows = useMemo(() => STYLE_IDS.map((id) => { const model = m.style === id ? m : applyEdit(m, { type: "setStyle", style: id }).model; return { id, views: SIDES.map(([f, name]) => ({ name, d: elevation(model, f, units) })) }; }), [m, units]);
  return <div className="col">{rows.map(({ id, views }) => <section key={id} className={`card col tight style-row${m.style === id ? " chosen" : ""}`} aria-label={STYLES[id].name}><div className="row"><div className="col" style={{ gap: 2, flex: 1, minWidth: 220 }}><h2>{STYLES[id].name}</h2><p className="muted small">{STYLES[id].about}</p></div>{m.style === id ? <span className="chip pass">In use</span> : canEdit && <button type="button" className="btn" onClick={() => onPick(id)}>Use {STYLES[id].name}</button>}</div>
    <div className="sides">{views.map(({ name, d }) => <figure key={name}><DrawingView d={d} /><figcaption className="small muted">{name}</figcaption></figure>)}</div></section>)}</div>;
}
