/** Fired on window when the browser's install offer arrives or is used up. */
export const INSTALL_CHANGED = "ynotlist:install-changed";

/**
 * Runs in <head>. The browser makes its offer once, as soon as the page
 * qualifies, which can be before the app's code has loaded. Kept for the
 * Install app button (lib/pwa.ts) instead of the browser's own banner.
 */
export const INSTALL_SCRIPT = `addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.__installPrompt=e;dispatchEvent(new Event("${INSTALL_CHANGED}"))})`;
