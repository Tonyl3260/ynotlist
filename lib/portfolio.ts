import { resolveCatalogCard } from "./catalog";
import { countLots, lotsOf } from "./lots";
import type { SavedHolding } from "./portfolio-store";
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

/** One row on Performance: copies of one version with the same details. */
export interface Holding extends HoldingDetails {
  key: string;
  productId: number | null;
  set: string | null;
  name: string;
  cardNumber: string;
  imageUrl: string;
  quantity: number;
  source:
    /** Copies held outside Collection. */
    | { type: "holding"; id: string; portfolioId: string }
    /** Copies in Collection, Incoming or Sell. No lotId = the ones without details yet. */
    | { type: "card"; card: Card; lotId: string | null };
}

export function localDate(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** The rows for the cards in Collection, Incoming and Sell: the same records, not a copy of them. */
export function holdingsFromCards(cards: Card[]): Holding[] {
  return cards.flatMap((card) => {
    if (card.status === "active" || card.copiesAcquired <= 0) return [];
    const printing = resolveCatalogCard(card);
    const shared = {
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

export const holdingFromSaved = ({ id, portfolioId, ...saved }: SavedHolding): Holding => ({
  ...saved,
  key: id,
  source: { type: "holding", id, portfolioId },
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

/** Anything a price can be looked up for. */
type Priced = Pick<Holding, "productId" | "set">;
type RangeStarts = Record<RangeId, string | null>;

/**
 * Where a range starts, or null without enough price history. The history
 * begins once at least half of these holdings had a price, since most cards
 * weren't out yet before that. MAX starts there, and so does any range that
 * would reach further back.
 */
function rangeStart(holdings: Priced[], book: PriceBook, range: RangeId): string | null {
  const end = book.dates[book.dates.length - 1];
  if (!end) return null;
  const pricedOn = (date: string) => holdings.filter((h) => book.priceAt(h, date) !== null).length;
  const enough = Math.max(1, pricedOn(end) / 2);
  const historyStart = book.dates.find((d) => d < end && pricedOn(d) >= enough);
  if (!historyStart) return null;
  const days = RANGES.find((r) => r.id === range)!.days;
  const wanted = days === null ? historyStart : addDays(end, -days);
  const start = wanted < historyStart ? historyStart : wanted;
  const hasBoth = holdings.some((h) => book.priceAt(h, start) !== null && book.priceAt(h, end) !== null);
  return hasBoth ? start : null;
}

export const rangeStarts = (holdings: Priced[], book: PriceBook | null): RangeStarts =>
  Object.fromEntries(RANGES.map(({ id }) => [id, book && rangeStart(holdings, book, id)])) as RangeStarts;

/** The picked range, or the longest shorter one there's enough history for. */
export function pickRange(starts: RangeStarts, picked: RangeId) {
  const upTo = RANGES.slice(0, RANGES.findIndex((r) => r.id === picked) + 1).reverse();
  return [...upTo, ...RANGES].find((r) => starts[r.id]) ?? null;
}

/** One card's price over a range. Days without a price leave a gap. Null with fewer than two prices. */
export function cardRange(card: Priced, book: PriceBook, start: string) {
  const points: RangeView["points"] = [];
  let missing = false;
  for (const date of [start, ...book.dates.filter((d) => d > start)]) {
    const value = book.priceAt(card, date);
    if (value === null) {
      missing = true;
      continue;
    }
    const previous = points.at(-1);
    const afterGap = !!previous && (missing || dayNumber(date) - dayNumber(previous.date) > CARRY_DAYS);
    points.push({ date, value, afterGap });
    missing = false;
  }
  if (points.length < 2) return null;
  const values = points.map((p) => p.value);
  const first = values[0];
  const change = values[values.length - 1] - first;
  return {
    points,
    change,
    percent: first > 0 ? (change / first) * 100 : null,
    low: Math.min(...values),
    high: Math.max(...values),
  };
}

/**
 * Where each range starts for one card. If it came out partway through,
 * that's its first price. Null only when there are fewer than two prices.
 */
export function cardStarts(card: Priced, book: PriceBook): RangeStarts {
  const first = book.dates.find((d) => book.priceAt(card, d) !== null);
  const end = book.dates[book.dates.length - 1];
  return Object.fromEntries(
    RANGES.map(({ id, days }) => {
      if (!first) return [id, null];
      const wanted = days === null ? first : addDays(end, -days);
      const start = wanted < first ? first : wanted;
      return [id, cardRange(card, book, start) ? start : null];
    })
  ) as RangeStarts;
}

export interface RangeView {
  start: string;
  end: string;
  points: { date: string; value: number; /** Prices are missing before this one, so no line leads to it. */ afterGap: boolean }[];
  /** How many holdings the line and the change count. */
  included: number;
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
  let included = 0;
  for (const h of holdings) {
    const prices = dates.map((d) => book.priceAt(h, d));
    if (prices.some((p) => p === null)) continue;
    prices.forEach((p, i) => (totals[i] += p! * h.quantity));
    included++;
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
    included,
    change,
    percent: first > 0 ? (change / first) * 100 : null,
    leftOut: holdings.length - included,
  };
}

/** How much something's value changed, and what it was worth before. */
export interface ValueChange {
  amount: number;
  from: number;
}

/** Null if it was worth nothing before. */
export const percentOf = ({ amount, from }: ValueChange): number | null => (from > 0 ? (amount / from) * 100 : null);

/**
 * Holding key -> how much its copies changed in value over a range. A card
 * that came out partway through counts from its first price.
 */
export function holdingChanges(holdings: Holding[], book: PriceBook, start: string): Map<string, ValueChange> {
  const end = book.dates[book.dates.length - 1];
  const changes = new Map<string, ValueChange>();
  for (const h of holdings) {
    const range = book.priceAt(h, end) === null ? null : cardRange(h, book, start);
    if (range) changes.set(h.key, { amount: range.change * h.quantity, from: range.points[0].value * h.quantity });
  }
  return changes;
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

/** Profit counts only holdings with both a price paid and a market price. `cost` is what those were bought for. */
export function summarizePerformance(holdings: Holding[], priceOf: (h: Holding) => number | null) {
  const result = { paid: 0, profit: 0, cost: 0, compared: 0, notPaid: 0, paidUnpriced: 0 };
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
      result.cost += h.pricePaid * h.quantity;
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
  change: ValueChange;
}

const addChanges = (a: ValueChange, b: ValueChange): ValueChange => ({ amount: a.amount + b.amount, from: a.from + b.from });

/** The versions that gained and lost the most over a range, five of each. */
export function topMovers(holdings: Holding[], changes: Map<string, ValueChange>): { gainers: Mover[]; losers: Mover[] } {
  const byProduct = new Map<number, Mover>();
  for (const h of holdings) {
    const change = changes.get(h.key);
    if (change === undefined || h.productId === null) continue;
    const { productId, name, cardNumber, imageUrl } = h;
    const known = byProduct.get(productId) ?? { productId, name, cardNumber, imageUrl, change: { amount: 0, from: 0 } };
    byProduct.set(productId, { ...known, change: addChanges(known.change, change) });
  }
  // Under half a cent is floating-point noise.
  const movers = [...byProduct.values()]
    .filter((m) => Math.abs(m.change.amount) >= 0.005)
    .sort((a, b) => b.change.amount - a.change.amount);
  return {
    gainers: movers.filter((m) => m.change.amount > 0).slice(0, 5),
    losers: movers.filter((m) => m.change.amount < 0).reverse().slice(0, 5),
  };
}

export interface SetValue {
  set: string;
  value: number;
  copies: number;
  /** Over the range, for the cards with enough prices. */
  change: ValueChange;
}

export function valueBySet(
  holdings: Holding[],
  priceOf: (h: Holding) => number | null,
  changes: Map<string, ValueChange>
): SetValue[] {
  const sets = new Map<string, SetValue>();
  for (const h of holdings) {
    const price = priceOf(h);
    if (price === null || !h.set) continue;
    const entry = sets.get(h.set) ?? { set: h.set, value: 0, copies: 0, change: { amount: 0, from: 0 } };
    entry.value += price * h.quantity;
    entry.copies += h.quantity;
    const change = changes.get(h.key);
    if (change) entry.change = addChanges(entry.change, change);
    sets.set(h.set, entry);
  }
  return [...sets.values()].sort((a, b) => b.value - a.value);
}
