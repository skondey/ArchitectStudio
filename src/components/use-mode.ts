"use client";
// Simple mode is for people with no building training. Architect mode shows every drawing and every number.
import { useSyncExternalStore } from "react";

const KEY = "architectstudio-mode", listeners = new Set<() => void>();
const subscribe = (fn: () => void) => { listeners.add(fn); window.addEventListener("storage", fn); return () => { listeners.delete(fn); window.removeEventListener("storage", fn); }; };
export function useArchitectMode() {
  const on = useSyncExternalStore(subscribe, () => { try { return localStorage.getItem(KEY) === "architect"; } catch { return false; } }, () => false);
  return [on, (v: boolean) => { try { localStorage.setItem(KEY, v ? "architect" : "simple"); } catch { /* the mode lasts until the page closes */ } listeners.forEach((f) => f()); }] as const;
}
