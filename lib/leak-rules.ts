/**
 * When a set leaves the Leaks page. Shared by the page and
 * scripts/update-leaks.ts, and checked by npm run test-leaks.
 */
import type { LeakedCard, UpcomingSet } from "./leaks";
import { addDays } from "./price-history";
import type { CatalogCard } from "./types";

/** A released set retires once this much of its leaked numbers are in the catalog. */
const RETIRE_SHARE = 0.9;
/** How long after release a leaked card has to show up. */
const MISSING_DAYS = 30;

type InCatalog = Pick<CatalogCard, "cardNumber" | "set" | "subTypes">;

/** "OP15EB04" -> ["OP15", "EB04"]. A joint release holds the cards of both. */
export const setCodes = (code: string): string[] => code.match(/[A-Z]+\d{2}/g) ?? [];

export const sharesSet = (a: string, b: string): boolean => setCodes(a).some((code) => setCodes(b).includes(code));

/** The catalog's cards that came out in this set, by number. */
function releasedCards(code: string, catalog: InCatalog[]): Map<string, InCatalog> {
  return new Map(catalog.filter((c) => sharesSet(c.set, code)).map((c) => [c.cardNumber, c]));
}

const isLate = (releasedOn: string, today: string) => addDays(releasedOn, MISSING_DAYS) <= today;

/**
 * True once a set is out and the catalog has 90% of its leaked numbers. After
 * 30 days, numbers TCGCSV never listed don't count anymore, so made-up or
 * mistyped ones can't keep a set here forever.
 */
export function isRetired(set: UpcomingSet, catalog: InCatalog[], today: string): boolean {
  if (set.releasedOn >= today) return false;
  const released = releasedCards(set.code, catalog);
  if (released.size === 0) return false;
  const counted = isLate(set.releasedOn, today)
    ? set.cards.filter((c) => c.productId !== null || released.has(c.cardNumber))
    : set.cards;
  const numbers = [...new Set(counted.map((c) => c.cardNumber))];
  return numbers.filter((n) => released.has(n)).length >= numbers.length * RETIRE_SHARE;
}

/** What's kept from a leak after its set retires, for the card's popout on Discover. */
export interface Reveal {
  /** YYYY-MM-DD */
  revealedOn?: string;
  /** Only if the catalog has none. */
  subTypes?: string;
}

/** By card number. */
export type Reveals = Record<string, Reveal>;

/** A leaked card of a retired set that isn't in the catalog yet. */
export interface WaitingCard {
  /** Its set. */
  code: string;
  releasedOn: string;
  card: LeakedCard;
}

export interface LeakState {
  sets: UpcomingSet[];
  waiting: WaitingCard[];
  reveals: Reveals;
  /** Set code -> the day it retired. */
  retired: Record<string, string>;
}

/** Retires the sets that are ready, and settles what's left of ones that did. `missing` never showed up. */
export function settleReleased(state: LeakState, catalog: InCatalog[], today: string): LeakState & { missing: WaitingCard[] } {
  const next = { sets: [] as UpcomingSet[], waiting: [] as WaitingCard[], reveals: { ...state.reveals }, retired: { ...state.retired } };
  const missing: WaitingCard[] = [];
  const leaving = [...state.waiting];
  for (const set of state.sets) {
    if (!isRetired(set, catalog, today)) {
      next.sets.push(set);
      continue;
    }
    next.retired[set.code] = today;
    leaving.push(...set.cards.map((card) => ({ code: set.code, releasedOn: set.releasedOn, card })));
  }
  const releasedIn = new Map([...new Set(leaving.map((w) => w.code))].map((code) => [code, releasedCards(code, catalog)]));
  for (const left of leaving) {
    const { card } = left;
    const released = releasedIn.get(left.code)!.get(card.cardNumber);
    if (released) {
      const known = next.reveals[card.cardNumber];
      const dates = [known?.revealedOn, card.isRevealDate ? card.revealedOn : undefined].filter((d) => d !== undefined).sort();
      const subTypes = known?.subTypes ?? (released.subTypes ? undefined : (card.subTypes ?? undefined));
      if (dates.length > 0 || subTypes) {
        next.reveals[card.cardNumber] = { ...(dates[0] && { revealedOn: dates[0] }), ...(subTypes && { subTypes }) };
      }
    } else if (isLate(left.releasedOn, today)) missing.push(left);
    else next.waiting.push(left);
  }
  return { ...next, missing };
}
