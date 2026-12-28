"use client";
// Autosave. Changes are sent after a short pause, one save at a time, always
// with the version they were based on so newer work is never overwritten.
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Result } from "@/lib/actions";

export type SaveState = "saved" | "waiting" | "saving" | "error";
export function useSaver<T>(firstVersion: number, send: (version: number, value: T) => Promise<Result<number>>) {
  const router = useRouter();
  const [state, setState] = useState<SaveState>("saved"), [message, setMessage] = useState("");
  const box = useRef({ version: firstVersion, value: undefined as T | undefined, dirty: false, stopped: false, timer: undefined as ReturnType<typeof setTimeout> | undefined, run: null as Promise<boolean> | null });
  const sendRef = useRef(send);
  useEffect(() => { sendRef.current = send; });

  const flush = useCallback((): Promise<boolean> => {
    const b = box.current; clearTimeout(b.timer);
    if (b.run) return b.run;
    if (!b.dirty) return Promise.resolve(!b.stopped);
    if (b.stopped) return Promise.resolve(false);
    b.run = (async () => {
      while (b.dirty && !b.stopped) {
        b.dirty = false; setState("saving");
        const r = await sendRef.current(b.version, b.value as T).catch((): Result<number> => ({ ok: false, code: "error", message: "No connection. Your latest changes are not saved yet." }));
        if (r.ok) { b.version = r.data; continue; }
        b.dirty = true; if (r.code === "conflict") b.stopped = true;
        setState("error"); setMessage(r.message); return false;
      }
      setState("saved"); setMessage(""); return true;
    })().finally(() => { b.run = null; });
    return b.run;
  }, []);
  const queue = useCallback((value: T) => { const b = box.current; b.value = value; b.dirty = true; if (b.stopped) return; setState((s) => (s === "saving" ? s : "waiting")); clearTimeout(b.timer); b.timer = setTimeout(flush, 900); }, [flush]);

  // Finish saving before moving to another page, so that page loads the latest version.
  useEffect(() => {
    const click = (e: MouseEvent) => {
      const a = (e.target as Element).closest?.("a[href^='/']"), b = box.current;
      if (!a || !(b.dirty || b.run) || b.stopped || e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
      e.preventDefault(); e.stopPropagation();
      void flush().then((ok) => { if (ok) router.push(a.getAttribute("href")!); });
    };
    const leave = (e: BeforeUnloadEvent) => { if (box.current.dirty || box.current.run) e.preventDefault(); };
    document.addEventListener("click", click, true); addEventListener("beforeunload", leave);
    return () => { document.removeEventListener("click", click, true); removeEventListener("beforeunload", leave); };
  }, [flush, router]);
  return { state, message, queue, flush };
}
export const SAVE_TEXT: Record<SaveState, string> = { saved: "All changes saved", waiting: "Changes not saved yet", saving: "Saving…", error: "Not saved" };
