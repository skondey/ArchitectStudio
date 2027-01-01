"use client";
// Holds the design being edited. A change shows at once and is saved in the
// background, one saved step per change, so undo works step by step. If the
// server refuses a change, the design goes back to the last saved state.
import { useCallback, useEffect, useRef, useState } from "react";
import { applyEdits, stepDesign } from "@/lib/actions";
import { applyEdit, editSchema, EditError, type Edit } from "@/model/edit";
import type { BuildingModel } from "@/model/schema";

export interface Saved { model: BuildingModel; version: number; undo: boolean; redo: boolean }
export interface Note { bad: boolean; /** Saved, but there is something to look at. */ check?: boolean; text: string }
type Op = { edits: Edit[]; say?: string } | { step: 1 | -1 };
const OFFLINE = "No connection. The last change was not saved. Please try again.";

/** Says what the limit is, so a typed size that is refused can be corrected. */
function outOfRange(i: { code: string; path: PropertyKey[]; minimum?: unknown; maximum?: unknown }) {
  const what = ({ w: "width", d: "depth", h: "height", sill: "height above the floor", length: "length", by: "distance", pitch: "slope" } as Record<string, string>)[String(i.path[0])] ?? String(i.path[0]);
  return i.code === "too_small" ? `The smallest ${what} allowed here is ${i.minimum} m.` : i.code === "too_big" ? `The largest ${what} allowed here is ${i.maximum} m.` : "That change is not possible.";
}
/** Runs edits one after another on a copy. */
export function tryEdits(model: BuildingModel, edits: Edit[]) {
  const changes: string[] = [], warnings: string[] = []; let m = model;
  for (const e of edits) { const ok = editSchema.safeParse(e); if (!ok.success) throw new EditError(outOfRange(ok.error.issues[0])); const r = applyEdit(m, e); m = r.model; changes.push(...r.changes); warnings.push(...r.warnings); }
  return { model: m, changes, warnings: [...new Set(warnings)] };
}
export function useDesign(id: string, first: Saved, onNote: (n: Note | null) => void) {
  const saved = useRef(first), queue = useRef<Op[]>([]), running = useRef(false), shown = useRef(first.model), [view, setView] = useState({ model: first.model, undo: first.undo, redo: first.redo, waiting: 0, stepping: false });
  const show = useCallback(() => { const q = queue.current; setView({ model: shown.current, undo: saved.current.undo || q.length > 0, redo: saved.current.redo && !q.length, waiting: q.length, stepping: q.some((o) => "step" in o) }); }, []);
  const pump = useCallback(async () => {
    if (running.current) return; running.current = true;
    while (queue.current.length) {
      const op = queue.current[0], v = saved.current.version;
      if ("step" in op) {
        const r = await stepDesign(id, v, op.step).catch(() => null);
        if (r?.ok) { saved.current = { model: r.data.model, version: r.data.version, undo: r.data.canUndo, redo: r.data.canRedo }; queue.current.shift(); onNote({ bad: false, text: op.step < 0 ? "Undone and saved." : "Redone and saved." }); }
        else { queue.current = []; onNote({ bad: true, text: r ? r.message : OFFLINE }); }
      } else {
        const r = await applyEdits(id, v, op.edits).catch(() => null);
        if (r?.ok) { saved.current = { model: r.data.model, version: r.data.version, undo: true, redo: false }; queue.current.shift(); if (op.say) onNote({ bad: false, text: op.say }); }
        else { queue.current = []; onNote({ bad: true, text: r ? r.message : OFFLINE }); }
      }
      if (!queue.current.length) shown.current = saved.current.model; show();
    }
    running.current = false;
  }, [id, onNote, show]);
  /** Applies a change now and saves it. Returns false when the change is not possible. */
  const commit = useCallback((edits: Edit[], say?: string): boolean => {
    if (queue.current.some((o) => "step" in o)) { onNote({ bad: true, text: "One moment. The last undo is still being saved." }); return false; }
    try { const r = tryEdits(shown.current, edits); shown.current = r.model; onNote(say ? null : { bad: false, check: r.warnings.length > 0, text: [...r.changes.slice(-2), ...r.warnings].map((t) => (/[.!?]$/.test(t) ? t : `${t}.`)).join(" ") }); }
    catch (e) { if (e instanceof EditError) { onNote({ bad: true, text: e.message }); return false; } throw e; }
    queue.current.push({ edits, say }); show(); void pump(); return true;
  }, [onNote, pump, show]);
  const step = useCallback((n: 1 | -1) => { if (queue.current.some((o) => "step" in o)) return; queue.current.push({ step: n }); show(); void pump(); }, [pump, show]);
  const version = useCallback(() => saved.current.version, []);
  useEffect(() => { if (!view.waiting) return; const stop = (e: BeforeUnloadEvent) => e.preventDefault(); window.addEventListener("beforeunload", stop); return () => window.removeEventListener("beforeunload", stop); }, [view.waiting]);
  return { ...view, commit, step, version };
}
