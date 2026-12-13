export type ResolvedTheme = "light" | "dark";

const STORAGE_KEY = "cosmic_downloader_theme";

export function loadThemePreference(): ResolvedTheme {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === "light" || raw === "dark") {
      return raw;
    }
  } catch {
    // Ignore storage access failures
  }
  if (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches
  ) {
    return "dark";
  }
  return "light";
}

export function saveThemePreference(theme: ResolvedTheme): void {
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // Ignore storage access failures
  }
}

export function applyThemeToDocument(theme: ResolvedTheme): ResolvedTheme {
  document.documentElement.setAttribute("data-theme-pref", theme);
  document.documentElement.setAttribute("data-resolved-theme", theme);
  return theme;
}
