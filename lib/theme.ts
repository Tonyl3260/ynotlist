import { duration, easing, reducedMotion } from "./motion";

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

const isLight = (theme: Theme) => theme === "light" || (theme === "system" && matchMedia(LIGHT_QUERY).matches);

function applyTheme() {
  const root = document.documentElement;
  root.dataset.theme = isLight(readTheme()) ? "light" : "dark";
  // The phone's browser bar matches the page.
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", getComputedStyle(root).getPropertyValue("--color-ink").trim());
}

/**
 * `from` is where the choice was made, in viewport pixels: the new theme
 * grows from there as a circle. Browsers without view transitions just switch.
 */
export function setTheme(theme: Theme, from?: { x: number; y: number }) {
  current = theme;
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // See `current` above.
  }
  const root = document.documentElement;
  const changes = root.dataset.theme !== (isLight(theme) ? "light" : "dark");
  if (!changes || !from || !document.startViewTransition) {
    applyTheme();
    return;
  }
  const wipe = !reducedMotion();
  if (wipe) root.dataset.wipe = "";
  const transition = document.startViewTransition(applyTheme);
  transition.finished.finally(() => delete root.dataset.wipe);
  if (!wipe) return;
  transition.ready
    .then(() => {
      const radius = Math.hypot(Math.max(from.x, innerWidth - from.x), Math.max(from.y, innerHeight - from.y));
      root.animate(
        { clipPath: [`circle(0px at ${from.x}px ${from.y}px)`, `circle(${radius}px at ${from.x}px ${from.y}px)`] },
        { duration: duration("theme"), easing: easing("in-out"), pseudoElement: "::view-transition-new(root)" }
      );
    })
    .catch(() => {});
}

/** Applies the saved theme and follows the device while it's set to System. Returns the cleanup. */
export function watchTheme(): () => void {
  applyTheme();
  const query = matchMedia(LIGHT_QUERY);
  query.addEventListener("change", applyTheme);
  return () => query.removeEventListener("change", applyTheme);
}
