import { load, save } from "./storage";

export type Theme = "light" | "dark";

/** The person's own choice if they made one, otherwise what their computer or phone is set to. */
export function currentTheme(): Theme {
  const saved = load<unknown>("theme", null);
  if (saved === "dark" || saved === "light") return saved;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function applyTheme(theme: Theme, remember = false) {
  document.documentElement.setAttribute("data-theme", theme);
  if (remember) save("theme", theme);
}
