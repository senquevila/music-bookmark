import { useSyncExternalStore } from "react";

/** A setting kept in localStorage that components can subscribe to. `null` = never chosen. */
function pref<T extends string>(key: string, values: readonly T[], apply: (value: T | null) => void) {
  const listeners = new Set<() => void>();
  const read = (): T | null => {
    try {
      const stored = localStorage.getItem(key);
      return values.find((v) => v === stored) ?? null;
    } catch {
      return null; // storage blocked: behave as "never chosen"
    }
  };
  let current = typeof localStorage === "undefined" ? null : read();
  apply(current);
  return {
    get: () => current,
    set(value: T) {
      current = value;
      try {
        localStorage.setItem(key, value);
      } catch {
        /* the choice still holds for this visit */
      }
      apply(value);
      listeners.forEach((l) => l());
    },
    use: () =>
      useSyncExternalStore(
        (l) => (listeners.add(l), () => listeners.delete(l)),
        () => current,
        () => null,
      ),
  };
}

export const THEMES = ["light", "dark"] as const;
export const LANGUAGES = ["en", "es"] as const;
export type Theme = (typeof THEMES)[number];
export type Lang = (typeof LANGUAGES)[number];

const doc = typeof document === "undefined" ? null : document.documentElement;

// No theme chosen yet = no attribute, so the CSS follows the system setting.
export const themePref = pref<Theme>("theme", THEMES, (v) => {
  if (!doc) return;
  if (v) doc.dataset.theme = v;
  else delete doc.dataset.theme;
});

export const langPref = pref<Lang>("lang", LANGUAGES, (v) => {
  if (doc) doc.lang = v ?? "en";
});

/** The theme actually showing: the chosen one, else the system's. */
export const useTheme = (): Theme => {
  const chosen = themePref.use();
  return chosen ?? (typeof matchMedia !== "undefined" && matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
};
