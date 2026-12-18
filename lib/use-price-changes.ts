"use client";

import { useCallback, useMemo } from "react";
import { addDays, priceAt, type SetPrices } from "./price-history";
import { useLatestFile } from "./use-prices";

/** latest.json goes back this far, so every card's change comes from one download. */
export const CHANGE_DAYS = 7;
/** How far the first day's price can be from the next day's before it looks wrong. */
const ODD_RATIO = 1.4;

export interface PriceChange {
  /** In dollars. */
  amount: number;
  percent: number;
}

/**
 * How much each card's saved price changed over the last 7 days. Null if it
 * hasn't loaded, there isn't enough history, or the first price looks wrong:
 * TCGplayer's is sometimes far off for a single day.
 */
export function usePriceChanges(): (productId: number | null | undefined) => PriceChange | null {
  const file = useLatestFile();
  // All at once, so a tile gets the same object each time and doesn't render again.
  const changes = useMemo(() => (file ? weekChanges(file) : null), [file]);
  // Stable across renders (unless changes itself changes), so callers can
  // safely depend on it in their own useMemo without recomputing every render.
  return useCallback((productId) => (productId && changes?.get(productId)) || null, [changes]);
}

function weekChanges(file: SetPrices): Map<number, PriceChange> {
  const changes = new Map<number, PriceChange>();
  const end = file.dates.at(-1);
  if (!end) return changes;
  const start = addDays(end, -CHANGE_DAYS);
  const dayAfter = addDays(start, 1);
  for (const productId of Object.keys(file.prices).map(Number)) {
    const from = priceAt(file, productId, start);
    const next = priceAt(file, productId, dayAfter);
    const to = priceAt(file, productId, end);
    if (!from || !next || to === null) continue;
    if (Math.max(from / next, next / from) > ODD_RATIO) continue;
    changes.set(productId, { amount: to - from, percent: (to / from - 1) * 100 });
  }
  return changes;
}
