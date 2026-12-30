"use client";

import { useMemo } from "react";
import { catalogCardId, computeOwnedByCardNumber, resolveCatalogCard } from "./catalog";
import { useCollection } from "./collection-context";
import { countsTowardPlayset } from "./types";

/** What the user has, looked up the way catalog cards need it. */
export function useOwnedCopies() {
  const { cards } = useCollection();

  /** By card number: every version that counts toward the playset. */
  const owned = useMemo(() => computeOwnedByCardNumber(cards), [cards]);
  /** By catalogCardId: copies of one exact version in Collection or Incoming. */
  const ownedByVersion = useMemo(() => {
    const result = new Map<string, number>();
    for (const c of cards) {
      const printing = countsTowardPlayset(c.status) && resolveCatalogCard(c);
      if (!printing) continue;
      const id = catalogCardId(printing);
      result.set(id, (result.get(id) ?? 0) + c.copiesAcquired);
    }
    return result;
  }, [cards]);
  /** catalogCardIds on the Wishlist. */
  const wishlisted = useMemo(() => {
    const ids = new Set<string>();
    for (const c of cards) {
      if (c.section !== "aa_wishlist" || c.status !== "active") continue;
      const printing = resolveCatalogCard(c);
      if (printing) ids.add(catalogCardId(printing));
    }
    return ids;
  }, [cards]);

  return { owned, ownedByVersion, wishlisted };
}
