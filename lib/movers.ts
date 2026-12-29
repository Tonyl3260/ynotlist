import { PROMO_SET } from "./blocks";
import { catalogCards } from "./catalog";
import { addDays } from "./price-history";
import type { CatalogCard } from "./types";

/**
 * How much a price has to move, in percent and dollars. The dollars keep out
 * cheap cards, where a few cents is already a big percentage.
 */
export function minimumsFor(days: number): { percent: number; dollars: number } {
  if (days <= 3) return { percent: 10, dollars: 1 };
  return { percent: days <= 7 ? 15 : 20, dollars: 2 };
}

/** A new card's first prices jump around, so it needs a week of them up to the start, and this many days in all. */
const MIN_PRICED_DAYS = 14;
const DAYS_BEFORE = 7;
/** Days a set needs to have been out, up to the start, for its drops to count. New sets nearly always fall from launch. */
export const SET_DAYS_BEFORE_DROP = 30;

/**
 * Expensive cards rarely sell, so one odd sale can move the price a lot and
 * leave it there for weeks, e.g. $5,625 for 40 days and then $7,000. There are
 * no sales numbers, so the price itself has to have changed more than once.
 */
export const EXPENSIVE = 500;
export const EXPENSIVE_MIN_CHANGES = 2;

export type Direction = "rising" | "dropping";

/** The periods to pick from. */
export const PERIODS = [1, 3, 7, 14, 21, 30];
export const DEFAULT_PERIOD = 7;

type PriceLookup = (card: CatalogCard, date: string) => number | null;

export interface Mover {
  card: CatalogCard;
  /** In dollars, on the first and last day. */
  from: number;
  to: number;
  percent: number;
}

/** Whether a price rose or dropped by at least the minimums for that many days. */
export function isBigMove(from: number | null, to: number | null, days: number, direction: Direction): boolean {
  if (!from || !to) return false;
  const { percent, dollars } = minimumsFor(days);
  // In whole cents, so rounding can't drop one that moved by exactly the minimum.
  const [first, last] = [Math.round(from * 100), Math.round(to * 100)];
  const change = direction === "rising" ? last - first : first - last;
  return change * 100 >= first * percent && change >= dollars * 100;
}

const median = (values: number[]): number => [...values].sort((a, b) => a - b)[values.length >> 1];

/**
 * Tells whether a set was out on a date: at least half of the cards priced at
 * `end` had a price by then. Preorders give a few cards one much earlier.
 * Promos come out all the time, so each one is judged by its own prices.
 */
function releasedSets(priceAt: PriceLookup, end: string) {
  const known = new Map<string, boolean>();
  return (card: CatalogCard, date: string): boolean => {
    const { set } = card;
    if (set === PROMO_SET) return priceAt(card, date) !== null;
    const key = `${set} ${date}`;
    let isOut = known.get(key);
    if (isOut === undefined) {
      const priced = catalogCards.filter((c) => c.set === set && priceAt(c, end) !== null);
      isOut = priced.filter((c) => priceAt(c, date) !== null).length * 2 >= priced.length;
      known.set(key, isOut);
    }
    return isOut;
  };
}

/** On how many of the days up to `end` the price was different from the day before. */
function priceChanges(priceAt: PriceLookup, card: CatalogCard, end: string, days: number): number {
  const prices = Array.from({ length: days + 1 }, (_, i) => priceAt(card, addDays(end, -i)));
  return prices.filter((price, i) => i > 0 && price !== prices[i - 1]).length;
}

/**
 * Cards whose price jumped or fell in the days up to `end`, biggest percentage first.
 *
 * TCGplayer's market price is sometimes far off for a day or two, e.g. $171,
 * $7.14, $151. Starting on one of those would look like a huge change, so the
 * price also has to have moved that much from the usual one in the week before.
 */
export function movingCards(priceAt: PriceLookup, end: string, days: number, direction: Direction): Mover[] {
  const wasOut = releasedSets(priceAt, end);
  return catalogCards
    .flatMap((card) => {
      const start = addDays(end, -days);
      const from = priceAt(card, start);
      const to = priceAt(card, end);
      if (!from || !to || !isBigMove(from, to, days, direction)) return [];
      const isExpensive = Math.max(from, to) >= EXPENSIVE;
      if (isExpensive && priceChanges(priceAt, card, end, days) < EXPENSIVE_MIN_CHANGES) return [];
      if (priceAt(card, addDays(end, 1 - MIN_PRICED_DAYS)) === null) return [];
      if (direction === "dropping" && !wasOut(card, addDays(start, -SET_DAYS_BEFORE_DROP))) return [];
      const before = Array.from({ length: DAYS_BEFORE }, (_, i) => priceAt(card, addDays(start, -i)));
      const known = before.filter((price) => price !== null);
      if (known.length < DAYS_BEFORE || !isBigMove(median(known), to, days, direction)) return [];
      return [{ card, from, to, percent: (to / from - 1) * 100 }];
    })
    .sort((a, b) => Math.abs(b.percent) - Math.abs(a.percent));
}

/** How many times higher or lower than usual a price has to be to look wrong. */
const ODD_RATIO = 1.4;

/**
 * Whether a card's price on a date looks wrong: far above or far below the
 * usual one both in the week before and the week after. A real change stays
 * close to one of them.
 */
export function isOddPrice(priceAt: PriceLookup, card: CatalogCard, date: string): boolean {
  const price = priceAt(card, date);
  const usual = (direction: 1 | -1) => {
    const week = Array.from({ length: 7 }, (_, i) => priceAt(card, addDays(date, direction * (i + 1))));
    const known = week.filter((p) => p !== null);
    return known.length > 0 ? median(known) : null;
  };
  const before = usual(-1);
  const after = usual(1);
  if (!price || !before || !after) return false;
  return price * ODD_RATIO <= Math.min(before, after) || price >= Math.max(before, after) * ODD_RATIO;
}
