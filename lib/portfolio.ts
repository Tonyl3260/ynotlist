import { resolveCatalogCard } from "./catalog";
import { countLots, lotsOf } from "./lots";
import { PERSONAL, type SavedHolding } from "./portfolio-store";
import { addDays, CARRY_DAYS, dayNumber } from "./price-history";
import { stripVersionTags, versionTags } from "./printings";
import { cardImageSrc, type Card, type Condition, type HoldingDetails } from "./types";
import type { PriceBook } from "./use-prices";

export const CONDITIONS: { value: Condition; label: string }[] = [
  { value: "NM", label: "Near Mint" },
  { value: "LP", label: "Lightly Played" },
  { value: "MP", label: "Moderately Played" },
  { value: "HP", label: "Heavily Played" },
  { value: "DMG", label: "Damaged" },
];

/** One row in a portfolio: copies of one version with the same details. */
export interface Holding extends HoldingDetails {
  key: string;
  portfolioId: string;
  productId: number | null;
  set: string | null;
  name: string;
  cardNumber: string;
  imageUrl: string;
  quantity: number;
  source:
    | { type: "holding"; id: string }
    /** Copies in Completed. No lotId = the ones without details yet. */
    | { type: "card"; card: Card; lotId: string | null };
}

export function localDate(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Personal Collection's rows for the Completed cards: the same records, not a copy of them. */
export function holdingsFromCards(cards: Card[]): Holding[] {
  return cards.flatMap((card) => {
    if (card.status !== "completed" || card.copiesAcquired <= 0) return [];
    const printing = resolveCatalogCard(card);
    const shared = {
      portfolioId: PERSONAL,
      productId: printing?.productId ?? null,
      set: printing?.set ?? null,
      name: card.name || printing?.name || "Untitled card",
      cardNumber: card.cardNumber ?? "",
      imageUrl: cardImageSrc(card),
    };
    const lots = lotsOf(card);
    const rows: Holding[] = lots.map(({ id, ...lot }) => ({
      ...shared,
      ...lot,
      key: `${card.id}:${id}`,
      source: { type: "card", card, lotId: id },
    }));
    const rest = card.copiesAcquired - countLots(lots);
    if (rest > 0) {
      // Null for a moment after saving, until the server sets it.
      const added = card.completedAt ?? card.createdAt;
      rows.push({
        ...shared,
        key: `${card.id}:rest`,
        quantity: rest,
        addedOn: localDate(added ? added.toDate() : undefined),
        ...(card.notes ? { notes: card.notes } : {}),
        source: { type: "card", card, lotId: null },
      });
    }
    return rows;
  });
}

export const holdingFromSaved = ({ id, ...saved }: SavedHolding): Holding => ({
  ...saved,
  key: id,
  source: { type: "holding", id },
});

/** "Nami (Alternate Art)" -> "Nami" and "Alternate Art". */
export const plainTitle = (name: string): string => stripVersionTags(name);
export const versionOf = (name: string): string => versionTags(name).join(", ") || "Regular";

export type RangeId = "1D" | "7D" | "1M" | "3M" | "6M" | "MAX";
export const RANGES: { id: RangeId; label: string; days: number | null }[] = [
  { id: "1D", label: "1 day", days: 1 },
  { id: "7D", label: "7 days", days: 7 },
  { id: "1M", label: "1 month", days: 30 },
  { id: "3M", label: "3 months", days: 90 },
  { id: "6M", label: "6 months", days: 182 },
  { id: "MAX", label: "all time", days: null },
];

/**
 * Where a range starts, or null without enough price history. Most cards
 * weren't out yet when prices begin, so MAX starts once at least half of
 * these holdings had a price.
 */
export function rangeStart(holdings: Holding[], book: PriceBook, range: RangeId): string | null {
  const end = book.dates[book.dates.length - 1];
  if (!end) return null;
  const pricedOn = (date: string) => holdings.filter((h) => book.priceAt(h, date) !== null).length;
  const days = RANGES.find((r) => r.id === range)!.days;
  if (days !== null) {
    const start = addDays(end, -days);
    const hasBoth = holdings.some((h) => book.priceAt(h, start) !== null && book.priceAt(h, end) !== null);
    return hasBoth ? start : null;
  }
  const enough = Math.max(1, pricedOn(end) / 2);
  return book.dates.find((d) => d < end && pricedOn(d) >= enough) ?? null;
}

export interface RangeView {
  start: string;
  end: string;
  points: { date: string; value: number; /** Prices are missing before this one, so no line leads to it. */ afterGap: boolean }[];
  /** Holding key -> how much its copies changed in value. */
  changes: Map<string, number>;
  change: number;
  percent: number | null;
  /** Holdings without a price all the way through the range. */
  leftOut: number;
}

/**
 * What today's holdings were worth over a range. The quantities never change
 * along the line, so it only moves with prices. Holdings missing a price
 * anywhere in the range are left out of all of it: one joining or leaving
 * partway would look like a gain or a loss.
 */
export function viewRange(holdings: Holding[], book: PriceBook, start: string): RangeView {
  const end = book.dates[book.dates.length - 1];
  const dates = [start, ...book.dates.filter((d) => d > start)];
  const totals = dates.map(() => 0);
  const changes = new Map<string, number>();
  for (const h of holdings) {
    const prices = dates.map((d) => book.priceAt(h, d));
    if (prices.some((p) => p === null)) continue;
    prices.forEach((p, i) => (totals[i] += p! * h.quantity));
    changes.set(h.key, (prices[prices.length - 1]! - prices[0]!) * h.quantity);
  }
  const first = totals[0];
  const change = totals[totals.length - 1] - first;
  return {
    start,
    end,
    points: dates.map((date, i) => ({
      date,
      value: totals[i],
      afterGap: i > 0 && dayNumber(date) - dayNumber(dates[i - 1]) > CARRY_DAYS,
    })),
    changes,
    change,
    percent: first > 0 ? (change / first) * 100 : null,
    leftOut: holdings.length - changes.size,
  };
}

/** Today's value of holdings that have a price, and how many don't. */
export function totalValue(holdings: Holding[], priceOf: (h: Holding) => number | null) {
  let value = 0;
  let unpriced = 0;
  for (const h of holdings) {
    const price = priceOf(h);
    if (price === null) unpriced++;
    else value += price * h.quantity;
  }
  return { value, unpriced };
}

/** Profit counts only holdings with both a price paid and a market price. */
export function summarizePerformance(holdings: Holding[], priceOf: (h: Holding) => number | null) {
  const result = { paid: 0, profit: 0, compared: 0, notPaid: 0, paidUnpriced: 0 };
  for (const h of holdings) {
    if (h.pricePaid === undefined) {
      result.notPaid++;
      continue;
    }
    result.paid += h.pricePaid * h.quantity;
    const price = priceOf(h);
    if (price === null) result.paidUnpriced++;
    else {
      result.profit += (price - h.pricePaid) * h.quantity;
      result.compared++;
    }
  }
  return result;
}

export interface Mover {
  productId: number;
  name: string;
  cardNumber: string;
  imageUrl: string;
  change: number;
}

/** The versions that gained and lost the most over a range, five of each. */
export function topMovers(holdings: Holding[], changes: Map<string, number>): { gainers: Mover[]; losers: Mover[] } {
  const byProduct = new Map<number, Mover>();
  for (const h of holdings) {
    const change = changes.get(h.key);
    if (change === undefined || h.productId === null) continue;
    const { productId, name, cardNumber, imageUrl } = h;
    const known = byProduct.get(productId) ?? { productId, name, cardNumber, imageUrl, change: 0 };
    byProduct.set(productId, { ...known, change: known.change + change });
  }
  // Under half a cent is floating-point noise.
  const movers = [...byProduct.values()].filter((m) => Math.abs(m.change) >= 0.005).sort((a, b) => b.change - a.change);
  return {
    gainers: movers.filter((m) => m.change > 0).slice(0, 5),
    losers: movers.filter((m) => m.change < 0).reverse().slice(0, 5),
  };
}

export function valueBySet(
  holdings: Holding[],
  priceOf: (h: Holding) => number | null
): { set: string; value: number; copies: number }[] {
  const sets = new Map<string, { set: string; value: number; copies: number }>();
  for (const h of holdings) {
    const price = priceOf(h);
    if (price === null || !h.set) continue;
    const entry = sets.get(h.set) ?? { set: h.set, value: 0, copies: 0 };
    entry.value += price * h.quantity;
    entry.copies += h.quantity;
    sets.set(h.set, entry);
  }
  return [...sets.values()].sort((a, b) => b.value - a.value);
}
