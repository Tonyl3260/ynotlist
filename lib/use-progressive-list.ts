"use client";

import { startTransition, useEffect, useState } from "react";

// Enough to fill a tall screen at once.
const FIRST_BATCH = 60;
// Small, so adding a batch never holds up a scroll frame for long.
const BATCH = 30;
// Keeps filling in even if the browser stays busy, e.g. during a long scroll.
const MAX_WAIT_MS = 200;

/**
 * Renders a long list in batches: the first right away, the rest whenever
 * the browser is idle. The whole list is normally in place before anyone
 * scrolls to the end, so the page doesn't grow under them. Changing
 * `resetKey` (e.g. the filters) goes back to the first batch.
 */
export function useProgressiveList(total: number, resetKey: string): number {
  const [state, setState] = useState({ resetKey, count: FIRST_BATCH });
  const count = state.resetKey === resetKey ? state.count : FIRST_BATCH;
  const hasMore = count < total;

  useEffect(() => {
    if (!hasMore) return;
    const addBatch = () => startTransition(() => setState({ resetKey, count: count + BATCH }));
    // Older Safari has no requestIdleCallback.
    if (!("requestIdleCallback" in window)) {
      const timer = setTimeout(addBatch, 50);
      return () => clearTimeout(timer);
    }
    const id = requestIdleCallback(addBatch, { timeout: MAX_WAIT_MS });
    return () => cancelIdleCallback(id);
  }, [hasMore, count, resetKey]);

  return count;
}
