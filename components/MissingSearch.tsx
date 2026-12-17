"use client";

import { useMemo, useState } from "react";
import { computeOwnedByCardNumber, searchBaseCards, targetCopies, type CanonicalCard } from "@/lib/catalog";
import { useCollection } from "@/lib/collection-context";
import { CardSearchModal } from "./CardSearchModal";
import { playsetLabel } from "./PlaysetMeter";
import { Icon } from "./ui/icons";

/** Finds single cards by name or number and adds them to Playset. */
export function MissingSearch({ onClose }: { onClose: () => void }) {
  const { cards, actions } = useCollection();
  const [adding, setAdding] = useState<string | null>(null);
  const owned = useMemo(() => computeOwnedByCardNumber(cards), [cards]);
  const inMissing = useMemo(
    () => new Set(cards.filter((c) => c.section === "playables" && c.status === "active").map((c) => c.cardNumber)),
    [cards]
  );

  async function add(card: CanonicalCard, copies: number) {
    setAdding(card.cardNumber);
    try {
      await actions.addToMissing(card, copies);
    } finally {
      setAdding(null);
    }
  }

  return (
    <CardSearchModal
      description="Adds the base version to your Playset list. You can change the amount afterwards."
      search={searchBaseCards}
      note={({ cardNumber }) => {
        const copies = owned.get(cardNumber) ?? 0;
        return copies > 0 ? playsetLabel(copies, targetCopies(cardNumber)) : null;
      }}
      controls={(card) => {
        const copies = Math.max(1, targetCopies(card.cardNumber) - (owned.get(card.cardNumber) ?? 0));
        return inMissing.has(card.cardNumber) ? (
          <span className="flex items-center gap-1.5 px-2 font-semibold text-gain">
            <Icon name="check" className="h-4 w-4" />
            In Playset
          </span>
        ) : (
          <button
            type="button"
            onClick={() => add(card, copies)}
            disabled={adding !== null}
            aria-label={`Add ${copies} of ${card.name} ${card.cardNumber}`}
            className="btn btn-quiet shrink-0"
          >
            Add {copies}
          </button>
        );
      }}
      onClose={onClose}
    />
  );
}
