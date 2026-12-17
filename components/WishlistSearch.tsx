"use client";

import { useMemo, useState } from "react";
import { catalogCardId, resolveCatalogCard, searchAllVersions } from "@/lib/catalog";
import { useCollection } from "@/lib/collection-context";
import { remainingCopies, type CatalogCard } from "@/lib/types";
import { CardSearchModal } from "./CardSearchModal";
import { CatalogPopout } from "./CatalogPopout";
import { QuantityInput } from "./QuantityInput";

/** Finds any version of a card by name or number and adds it to the Wishlist. */
export function WishlistSearch({ onClose }: { onClose: () => void }) {
  const { cards } = useCollection();
  const [openCard, setOpenCard] = useState<CatalogCard | null>(null);
  /** catalogCardId -> copies still wanted. */
  const wanted = useMemo(() => {
    const result = new Map<string, number>();
    for (const c of cards) {
      const printing = c.section === "aa_wishlist" && c.status === "active" && resolveCatalogCard(c);
      if (!printing) continue;
      const id = catalogCardId(printing);
      result.set(id, (result.get(id) ?? 0) + remainingCopies(c));
    }
    return result;
  }, [cards]);

  return (
    <>
      <CardSearchModal
        description="Adds the exact version you pick to your Wishlist, including alt arts, promos and DON!! cards."
        search={searchAllVersions}
        note={(card) => {
          const copies = wanted.get(catalogCardId(card));
          return copies ? `${copies} on your Wishlist` : null;
        }}
        controls={(card) => <AddControls card={card} />}
        onOpen={setOpenCard}
        onClose={onClose}
      />
      {openCard && (
        <CatalogPopout key={catalogCardId(openCard)} card={openCard} onClose={() => setOpenCard(null)} />
      )}
    </>
  );
}

function AddControls({ card }: { card: CatalogCard }) {
  const { actions } = useCollection();
  const [amount, setAmount] = useState(1);
  return (
    <div className="flex shrink-0 items-center gap-1.5">
      <QuantityInput
        value={amount}
        min={1}
        max={999}
        onCommit={setAmount}
        label="Copies to add"
        // 16px on phones stops iOS from zooming in on focus.
        className="h-9 w-10 rounded-md border border-line bg-raised text-sm font-semibold hover:bg-hover touch:h-11 touch:text-base"
      />
      <button
        type="button"
        onClick={() => {
          void actions.addMoreToWishlist(card, amount);
          setAmount(1);
        }}
        aria-label={`Add ${amount} of ${card.name} ${card.cardNumber}`}
        className="btn btn-quiet"
      >
        Add
      </button>
    </div>
  );
}
