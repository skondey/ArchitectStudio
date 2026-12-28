"use client";
// Switches light and dark mode and remembers the choice for a year. Until the
// user chooses, the page follows the device setting.
import { useSyncExternalStore } from "react";

const listeners = new Set<() => void>();
function subscribe(fn: () => void) {
  const media = matchMedia("(prefers-color-scheme: dark)");
  listeners.add(fn); media.addEventListener("change", fn);
  return () => { listeners.delete(fn); media.removeEventListener("change", fn); };
}
export const isDark = () => (document.documentElement.dataset.theme ?? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")) === "dark";
export const useDark = () => useSyncExternalStore(subscribe, isDark, () => false);

export function ThemeToggle() {
  const dark = useDark();
  const toggle = () => {
    const next = dark ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    document.cookie = `theme=${next}; path=/; max-age=31536000; samesite=lax`;
    listeners.forEach((fn) => fn());
  };
  return <button type="button" className="btn" onClick={toggle}>{dark ? "Light mode" : "Dark mode"}</button>;
}
