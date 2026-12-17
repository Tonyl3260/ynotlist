export type Theme = "dark" | "light" | "system";

const THEME_KEY = "ynotlist:theme";
const LIGHT_QUERY = "(prefers-color-scheme: light)";

/** Runs in <head> before anything paints, so a light page never flashes dark. Matches applyTheme. */
export const THEME_SCRIPT = `(function(){var t;try{t=localStorage.getItem("${THEME_KEY}")}catch(e){}
var light=t==="light"||(t==="system"&&matchMedia("${LIGHT_QUERY}").matches);
document.documentElement.dataset.theme=light?"light":"dark"})()`;

// Kept here too, so a choice still applies for this visit if storage is unavailable.
let current: Theme | null = null;

export function readTheme(): Theme {
  if (current) return current;
  let stored: string | null = null;
  try {
    stored = localStorage.getItem(THEME_KEY);
  } catch {
    // Storage unavailable (e.g. private browsing): use the default.
  }
  current = stored === "light" || stored === "system" ? stored : "dark";
  return current;
}

function applyTheme() {
  const theme = readTheme();
  const isLight = theme === "light" || (theme === "system" && matchMedia(LIGHT_QUERY).matches);
  const root = document.documentElement;
  root.dataset.theme = isLight ? "light" : "dark";
  // The phone's browser bar matches the page.
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", getComputedStyle(root).getPropertyValue("--color-ink").trim());
}

export function setTheme(theme: Theme) {
  current = theme;
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // See `current` above.
  }
  applyTheme();
}

/** Applies the saved theme and follows the device while it's set to System. Returns the cleanup. */
export function watchTheme(): () => void {
  applyTheme();
  const query = matchMedia(LIGHT_QUERY);
  query.addEventListener("change", applyTheme);
  return () => query.removeEventListener("change", applyTheme);
}
