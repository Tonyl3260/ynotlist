/**
 * The price files on the public `price-data` branch: one per set, plus
 * latest.json with the last few days of every set. Written by
 * scripts/update-prices.ts and read by lib/use-prices.ts. They hold product
 * IDs, dates and prices, and nothing about anyone's collection.
 */

export interface SetPrices {
  /** YYYY-MM-DD, oldest first. */
  dates: string[];
  /** Product ID -> its market price in cents on each date. Null where there was none. */
  prices: Record<string, (number | null)[]>;
  /** Only in latest.json: the lowest listing of each product, in cents, on its newest date. */
  low?: { date: string; prices: Record<string, number> };
}

/** How long a price stands in for missing ones after it. */
export const CARRY_DAYS = 7;
/** Older prices are kept once a week. */
export const DAILY_DAYS = 90;

const DAY_MS = 24 * 60 * 60 * 1000;

export const dayNumber = (date: string): number => Math.round(Date.parse(date) / DAY_MS);
export const dateOfDay = (day: number): string => new Date(day * DAY_MS).toISOString().slice(0, 10);
export const addDays = (date: string, days: number): string => dateOfDay(dayNumber(date) + days);
/** Price dates are UTC, like TCGCSV's. */
export const todayUtc = (): string => new Date().toISOString().slice(0, 10);
export const weekOf = (date: string): number => Math.floor(dayNumber(date) / 7);

/** A product's price in dollars: the last known one, if it's at most 7 days older than `date`. */
export function priceAt(file: SetPrices, productId: number, date: string): number | null {
  const row = file.prices[productId];
  if (!row) return null;
  // The last recorded date that isn't after `date`.
  let low = 0;
  let high = file.dates.length;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (file.dates[mid] <= date) low = mid + 1;
    else high = mid;
  }
  const oldest = addDays(date, -CARRY_DAYS);
  for (let i = low - 1; i >= 0 && file.dates[i] >= oldest; i--) {
    const cents = row[i];
    if (cents !== null && cents !== undefined) return cents / 100;
  }
  return null;
}

/** The prices a card or sealed product comes with. */
interface ListedPrice {
  productId: number | null;
  marketPrice: number | null;
  lowPrice: number | null;
  priceDate: string;
}

/** Puts each card's newest price from latest.json on it. One that isn't in there, or is newer already, stays as it is. */
export function updatePrices(cards: ListedPrice[], { dates, prices, low }: SetPrices): void {
  for (const card of cards) {
    const row = card.productId ? prices[card.productId] : undefined;
    if (!row) continue;
    let i = dates.length - 1;
    while (i >= 0 && (row[i] ?? null) === null) i--;
    if (i < 0 || dates[i] <= card.priceDate) continue;
    // The lowest listing has to be from the same day as the price beside it.
    const lowest = low?.date === dates[i] ? low.prices[card.productId!] : undefined;
    card.marketPrice = row[i]! / 100;
    card.lowPrice = lowest === undefined ? null : lowest / 100;
    card.priceDate = dates[i];
  }
}

/** The dates to keep: every day for 90 days, then the first one of each week. */
export function keptDates(dates: string[], latest: string): string[] {
  const dailyFrom = addDays(latest, 1 - DAILY_DAYS);
  const weeks = new Set<number>();
  return [...new Set(dates)].sort().filter((date) => {
    const isFirstOfWeek = !weeks.has(weekOf(date));
    weeks.add(weekOf(date));
    return date >= dailyFrom || isFirstOfWeek;
  });
}

/** Adds one date's prices (product ID -> cents) to a set, replacing that date if it's there. */
export function withDate(file: SetPrices, date: string, added: Map<number, number>): SetPrices {
  const dates = [...new Set([...file.dates, date])].sort();
  return project(file, dates, (productId, d) => (d === date ? (added.get(productId) ?? null) : undefined), [
    ...added.keys(),
  ]);
}

/** Only the given dates. Products left without any price are dropped. */
export function onlyDates(file: SetPrices, dates: string[]): SetPrices {
  return project(file, dates, () => undefined, []);
}

function project(
  file: SetPrices,
  dates: string[],
  override: (productId: number, date: string) => number | null | undefined,
  extraIds: number[]
): SetPrices {
  const at = new Map(file.dates.map((d, i) => [d, i]));
  const prices: SetPrices["prices"] = {};
  for (const id of new Set([...Object.keys(file.prices), ...extraIds.map(String)])) {
    const row = dates.map((date) => {
      const changed = override(Number(id), date);
      if (changed !== undefined) return changed;
      const i = at.get(date);
      return i === undefined ? null : (file.prices[id]?.[i] ?? null);
    });
    if (row.some((cents) => cents !== null)) prices[id] = row;
  }
  return { dates, prices };
}
