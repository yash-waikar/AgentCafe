import { useEffect, useSyncExternalStore } from "react";

export type Theme = "light" | "dark" | "system";

/**
 * Light by default; users pick light, dark or system from the theme switch. Only an explicit
 * choice is saved. (v2 key: the first version saved "system" on every visit, so browsers set
 * to dark mode, such as Edge, opened the app in dark without anyone choosing it.)
 */
const KEY = "agent-cafe-theme-v2";
const DEFAULT: Theme = "light";

function read(): Theme {
  const v = localStorage.getItem(KEY);
  return v === "light" || v === "dark" || v === "system" ? v : DEFAULT;
}

let current: Theme = read();
const listeners = new Set<() => void>();

function resolve(t: Theme): "light" | "dark" {
  if (t !== "system") return t;
  return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function applyTheme(t: Theme = current) {
  document.documentElement.classList.toggle("dark", resolve(t) === "dark");
}

export function setTheme(t: Theme) {
  current = t;
  localStorage.setItem(KEY, t);
  applyTheme(t);
  for (const l of listeners) l();
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** Shared theme state: every component using this hook sees the same value. */
export function useTheme() {
  const theme = useSyncExternalStore(subscribe, () => current);
  useEffect(() => {
    if (theme !== "system") return;
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => applyTheme("system");
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [theme]);
  return [theme, setTheme] as const;
}
