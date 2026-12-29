import type { Card, Lot } from "./types";

/**
 * A Collection card's copies are counted by copiesAcquired. Its lots only add
 * details to some of them, so a count changed anywhere in the app stays
 * right: copies without details go first, then the newest lots.
 */
export function lotsWithin(lots: Lot[] | undefined, copies: number): Lot[] {
  const kept: Lot[] = [];
  let left = copies;
  for (const lot of lots ?? []) {
    const quantity = Math.min(lot.quantity, left);
    if (quantity > 0) kept.push(quantity === lot.quantity ? lot : { ...lot, quantity });
    left -= quantity;
  }
  return kept;
}

export const lotsOf = (card: Pick<Card, "lots" | "copiesAcquired">): Lot[] => lotsWithin(card.lots, card.copiesAcquired);
/** Splits a card's details when some of its copies are moved: copies without details go first, then the newest lots. */
export function splitLots(card: Pick<Card, "lots" | "copiesAcquired">, moving: number): { kept: Lot[]; moved: Lot[] } {
  const kept = lotsWithin(lotsOf(card), card.copiesAcquired - moving);
  const moved = lotsOf(card).flatMap((lot) => {
    const stays = kept.find((k) => k.id === lot.id)?.quantity ?? 0;
    if (stays === lot.quantity) return [];
    return [stays === 0 ? lot : { ...lot, id: newLotId(), quantity: lot.quantity - stays }];
  });
  return { kept, moved };
}

export const countLots = (lots: Lot[]): number => lots.reduce((sum, l) => sum + l.quantity, 0);
export const newLotId = (): string => crypto.randomUUID();
