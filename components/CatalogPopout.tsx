"use client";

import { catalogCardId, resolveCatalogCard } from "@/lib/catalog";
import { useCollection } from "@/lib/collection-context";
import type { ReactNode } from "react";
import type { CatalogCard } from "@/lib/types";
import { useOwnedCopies } from "@/lib/use-owned-copies";
import { CardDetailPopout } from "./CardDetailPopout";

/** The card popout for a catalog card, on Discover and in Deck Building. */
export function CatalogPopout({
  card,
  note,
  onClose,
}: {
  card: CatalogCard;
  /** Can depend on the version that's showing. */
  note?: (version: CatalogCard) => ReactNode;
  onClose: () => void;
}) {
  const { cards, actions } = useCollection();
  const { owned, ownedByVersion, wishlisted } = useOwnedCopies();
  return (
    <CardDetailPopout
      printing={card}
      note={note}
      catalog={{
        owned: owned.get(card.cardNumber) ?? 0,
        versionOwned: (version) => ownedByVersion.get(catalogCardId(version)) ?? 0,
        wishlisted,
        onAdd: async (version, copies) => {
          await actions.addToWishlist(version, copies);
          onClose();
        },
        onRemove: actions.removeFromWishlist,
        completedOf: (version) => cards.filter((c) => c.status === "completed" && resolveCatalogCard(c) === version),
        actions,
      }}
      onClose={onClose}
    />
  );
}
