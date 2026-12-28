import { catalogCards, findBasePrinting, getCanonicalCards, splitSubTypes } from "./catalog";
import type { LeakedCard } from "./leaks";
import { hasAltArtTag, hasChaseArtTag } from "./printings";
import type { CatalogCard } from "./types";

const MAX_PAIRS = 12;
const MAX_ALT_PAIRS = 8;

export interface LeakPairs {
  /** The regular version of each card: most shared types first, then highest price. */
  recommended: CatalogCard[];
  /** Alt arts, SPs, mangas and the like: highest price first. */
  alts: CatalogCard[];
}

/** Released cards that share at least one of these types, by its exact name. */
export function findPairs(
  leaked: Pick<LeakedCard, "cardNumber" | "subTypes">,
  priceOf: (card: CatalogCard) => number | null
): LeakPairs {
  const types = new Set(splitSubTypes(leaked.subTypes));
  const shared = (c: CatalogCard) =>
    c.cardNumber === leaked.cardNumber ? 0 : new Set(splitSubTypes(c.subTypes).filter((t) => types.has(t))).size;
  const rank = (cards: CatalogCard[]) => cards.map((card) => ({ card, shared: shared(card), price: priceOf(card) ?? -1 })).filter((p) => p.shared > 0);
  return {
    recommended: rank(getCanonicalCards().filter((c) => c.hasBase))
      .sort((a, b) => b.shared - a.shared || b.price - a.price)
      .slice(0, MAX_PAIRS)
      .map((p) => p.card),
    alts: rank(catalogCards.filter((c) => hasChaseArtTag(c.name)))
      .sort((a, b) => b.price - a.price)
      .slice(0, MAX_ALT_PAIRS)
      .map((p) => p.card),
  };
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
