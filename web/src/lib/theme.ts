import { useEffect, useState } from "react";

export type Theme = "light" | "dark" | "system";
const KEY = "agent-cafe-theme";

function resolve(t: Theme): "light" | "dark" {
  if (t !== "system") return t;
  return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function applyTheme(t: Theme = (localStorage.getItem(KEY) as Theme | null) ?? "system") {
  document.documentElement.classList.toggle("dark", resolve(t) === "dark");
}

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(() => (localStorage.getItem(KEY) as Theme | null) ?? "system");
  useEffect(() => {
    localStorage.setItem(KEY, theme);
    applyTheme(theme);
    if (theme !== "system") return;
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => applyTheme("system");
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [theme]);
  return [theme, setTheme] as const;
}
