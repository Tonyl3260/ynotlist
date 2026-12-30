import { PROMO_RARITY, PROMO_SET } from "./blocks";
import { catalogCards, findBasePrinting, getCanonicalCards, releaseDateOf, typesOf } from "./catalog";
import type { LeakedCard } from "./leaks";
import { hasAltArtTag, isPlainAltArt } from "./printings";
import type { CatalogCard } from "./types";

export type PairSort = "newest" | "price" | "shared";

export interface Pair {
  card: CatalogCard;
  /** How many types it has in common with the leaked card. */
  shared: number;
}

export interface LeakPairs {
  /** The regular version of each card. */
  recommended: Pair[];
  /** Alt arts and SPs. No mangas, and no promos, which are mostly prize cards. */
  alts: Pair[];
}

/** Whether a card with `own` types fits a type. "Former Roger Pirates" takes in "Roger Pirates" too, but not the other way around. */
export const fitsType = (own: string[], type: string): boolean =>
  own.includes(type) || (type.startsWith("Former ") && own.includes(type.slice("Former ".length)));

/** Every released card that fits at least one of these types. */
export function findPairs(leaked: Pick<LeakedCard, "cardNumber" | "subTypes">): LeakPairs {
  const types = typesOf(leaked.subTypes);
  const pair = (cards: CatalogCard[]): Pair[] =>
    cards.flatMap((card) => {
      if (card.cardNumber === leaked.cardNumber) return [];
      const own = typesOf(card.subTypes);
      const shared = types.filter((t) => fitsType(own, t)).length;
      return shared > 0 ? [{ card, shared }] : [];
    });
  return {
    recommended: pair(getCanonicalCards().filter((c) => c.hasBase)),
    alts: pair(catalogCards.filter((c) => c.set !== PROMO_SET && c.rarity !== PROMO_RARITY && isPlainAltArt(c))),
  };
}

/** Ties go by the other two, so the order never looks random. */
export function sortPairs(pairs: Pair[], sort: PairSort, priceOf: (card: CatalogCard) => number | null): Pair[] {
  const by: Record<PairSort, (a: Pair, b: Pair) => number> = {
    newest: (a, b) => releaseDateOf(b.card).localeCompare(releaseDateOf(a.card)),
    price: (a, b) => (priceOf(b.card) ?? -1) - (priceOf(a.card) ?? -1),
    shared: (a, b) => b.shared - a.shared,
  };
  const order = [by[sort], by.newest, by.shared, by.price];
  return [...pairs].sort((a, b) => order.reduce((result, compare) => result || compare(a, b), 0));
}

const byProductId = new Map(catalogCards.map((c) => [c.productId, c]));

/** The same card on Discover, once it's there. */
export function releasedVersion(leaked: LeakedCard): CatalogCard | null {
  return (
    (leaked.productId ? byProductId.get(leaked.productId) : undefined) ??
    // Without a product ID it's the regular version, and an alt art never stands in for it.
    (hasAltArtTag(leaked.name) ? null : findBasePrinting(leaked.cardNumber))
  );
}
