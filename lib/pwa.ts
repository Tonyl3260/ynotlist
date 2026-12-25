import { useSyncExternalStore } from "react";
import { INSTALL_CHANGED as CHANGED } from "./install-script";

/** Chrome's offer to install the app, held until the Install app button uses it. */
interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

declare global {
  interface Window {
    __installPrompt?: InstallPromptEvent;
  }
  interface Navigator {
    /** Safari only: true when opened from the home screen. */
    standalone?: boolean;
  }
}

/** Opened from the home screen or as an installed app, rather than in a browser tab. */
export function isStandalone(): boolean {
  return matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
}

/** iPhone and iPad, whose browsers install only through the Share menu. iPads say they're Macs. */
function isIos(): boolean {
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
}

/**
 * True for the browser inside an app such as Instagram or LinkedIn. Google can
 * refuse to sign anyone in there. On iPhones, those leave "Safari" out of their
 * name, but so does the home screen app, which is fine.
 */
export function isInAppBrowser(): boolean {
  if (isStandalone()) return false;
  const agent = navigator.userAgent;
  return (
    /FBAN|FBAV|Instagram|LinkedInApp|Snapchat|musical_ly|BytedanceWebview|\bLine\/|; wv\)/.test(agent) ||
    (/iPhone|iPad|iPod/.test(agent) && !/Safari\//.test(agent))
  );
}

/**
 * How this device can install the app: "prompt" for a button that asks the
 * browser, "ios" for the Share menu steps, or null (installed already, or the
 * browser can't).
 */
export type InstallWay = "prompt" | "ios" | null;

function installWay(): InstallWay {
  if (isStandalone()) return null;
  if (window.__installPrompt) return "prompt";
  return isIos() ? "ios" : null;
}

function subscribe(onChange: () => void) {
  const installed = () => {
    window.__installPrompt = undefined;
    onChange();
  };
  const display = matchMedia("(display-mode: standalone)");
  addEventListener(CHANGED, onChange);
  addEventListener("appinstalled", installed);
  display.addEventListener("change", onChange);
  return () => {
    removeEventListener(CHANGED, onChange);
    removeEventListener("appinstalled", installed);
    display.removeEventListener("change", onChange);
  };
}

export function useInstallWay(): InstallWay {
  return useSyncExternalStore(subscribe, installWay, () => null);
}

/** Shows the browser's install dialog. Each offer works once, so it's used up either way. */
export async function promptInstall(): Promise<boolean> {
  const offer = window.__installPrompt;
  if (!offer) return false;
  window.__installPrompt = undefined;
  dispatchEvent(new Event(CHANGED));
  await offer.prompt();
  const { outcome } = await offer.userChoice;
  return outcome === "accepted";
}

/** Saves the app on the device (public/sw.js). Production only: in development it would keep old code. */
export function registerServiceWorker() {
  if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
  navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {
    // The app works the same without it, just less quickly.
  });
}
