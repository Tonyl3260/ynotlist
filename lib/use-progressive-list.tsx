"use client";

import { startTransition, useEffect, useState, type ReactNode } from "react";

// Small, so adding one never holds up scrolling or a tap for long. 24 fills
// whole rows at 3, 4, 6 and 8 columns. The first batch is the same: a bigger
// screen gets more right after, until it's full plus one screen below.
const BATCH = 24;
const FIRST_BATCH = BATCH;
// Batches keep coming until the list reaches this far below the screen (one
// screen height), so a normal scroll never reaches a gap.
const AHEAD = "100%";

/** The nearest ancestor that scrolls, for lists inside a dialog or panel. Null means the page. */
function scrollParent(el: HTMLElement): HTMLElement | null {
  for (let node = el.parentElement; node && node !== document.body; node = node.parentElement) {
    if (/auto|scroll|overlay/.test(getComputedStyle(node).overflowY)) return node;
  }
  return null;
}

/**
 * Renders a long list in batches: the first right away, then another each
 * time the end comes near as you scroll. Only what's been scrolled to is ever
 * on the page, which keeps phones fast with thousands of cards. Put `sentinel`
 * right after the list. Changing `resetKey` (e.g. the filters) goes back to
 * the first batch.
 */
export function useProgressiveList(total: number, resetKey: string): { count: number; sentinel: ReactNode } {
  const [state, setState] = useState({ resetKey, count: FIRST_BATCH });
  const count = state.resetKey === resetKey ? state.count : FIRST_BATCH;
  const hasMore = count < total;
  const [marker, setMarker] = useState<HTMLElement | null>(null);

  useEffect(() => {
    if (!hasMore || !marker) return;
    // Reports right away if the end is already near (a tall screen, a short
    // batch), so batches keep coming until the screen is full.
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) startTransition(() => setState({ resetKey, count: count + BATCH }));
      },
      { root: scrollParent(marker), rootMargin: `${AHEAD} 0px` }
    );
    observer.observe(marker);
    return () => observer.disconnect();
  }, [hasMore, marker, count, resetKey]);

  const sentinel = hasMore ? <div ref={setMarker} aria-hidden className="h-px" /> : null;
  return { count, sentinel };
}
