/*
 * Durations and easings for animations run from scripts. The values live in
 * app/theme.css, with the CSS ones, so there's one place to change them.
 */

type Duration = "press" | "menu" | "menu-exit" | "modal" | "modal-exit" | "move" | "spring" | "theme";
type Easing = "out" | "in" | "in-out" | "spring";

const read = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

/** In milliseconds. */
export function duration(name: Duration): number {
  const value = read(`--duration-${name}`);
  return value.endsWith("ms") ? parseFloat(value) : parseFloat(value) * 1000 || 0;
}

export function easing(name: Easing): string {
  return read(`--ease-${name}`) || "ease-out";
}

/** Movement becomes a fade, or nothing, when the device asks for less motion. */
export const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Removing one item from a list or grid: it fades out, then the items after
 * it slide up to close the gap, and focus moves to the next one if it was
 * inside. `remove` takes it out of the data; if it's still on the page a
 * couple of seconds later (the delete failed), it fades back.
 */
export function collapseOut(item: Element | null | undefined, remove: () => void) {
  const list = item?.parentElement;
  if (!(item instanceof HTMLElement) || !list) {
    remove();
    return;
  }
  const hadFocus = item.contains(document.activeElement);
  const next = (item.nextElementSibling ?? item.previousElementSibling) as HTMLElement | null;
  const others = ([...list.children] as HTMLElement[]).filter((el) => el !== item);
  const still = reducedMotion();

  const fade = still
    ? null
    : item.animate([{ opacity: 1 }, { opacity: 0, transform: "scale(0.96)" }], {
        duration: duration("menu-exit"),
        easing: easing("in"),
        fill: "forwards",
      });

  const close = () => {
    const before = new Map(others.map((el) => [el, el.getBoundingClientRect()]));
    const observer = new MutationObserver(() => {
      if (item.isConnected) return;
      observer.disconnect();
      window.clearTimeout(giveUp);
      if (!still) {
        for (const el of others) {
          if (!el.isConnected) continue;
          const from = before.get(el)!;
          const to = el.getBoundingClientRect();
          const dx = from.left - to.left;
          const dy = from.top - to.top;
          if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) continue;
          el.animate([{ translate: `${dx}px ${dy}px` }, { translate: "0 0" }], {
            duration: duration("menu"),
            easing: easing("in-out"),
          });
        }
      }
      if (hadFocus && next?.isConnected) {
        next.querySelector<HTMLElement>(".tile-open, a[href], button:not([disabled])")?.focus({ preventScroll: true });
      }
    });
    observer.observe(list, { childList: true });
    const giveUp = window.setTimeout(() => {
      observer.disconnect();
      fade?.reverse();
    }, 2500);
    remove();
  };

  if (fade) fade.finished.then(close, close);
  else close();
}
