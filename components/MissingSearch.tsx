"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { computeOwnedByCardNumber, searchBaseCards, targetCopies, type CanonicalCard } from "@/lib/catalog";
import { useCollection } from "@/lib/collection-context";
import { formatPrice } from "@/lib/tcgplayer";
import { playsetLabel } from "./PlaysetMeter";
import { Icon } from "./ui/icons";
import { Modal } from "./ui/Modal";

const MAX_RESULTS = 50;

/** Finds single cards by name or number and adds them to Missing Playables. */
export function MissingSearch({ onClose }: { onClose: () => void }) {
  const { cards, actions } = useCollection();
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState<string | null>(null);
  const deferredQuery = useDeferredValue(query);
  const results = useMemo(() => searchBaseCards(deferredQuery), [deferredQuery]);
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
    <Modal
      title="Search cards to add"
      description="Adds the base version to Missing Playables. You can change the amount afterwards."
      width="sm:max-w-2xl"
      onClose={onClose}
    >
      <div className="sticky top-0 z-10 bg-surface pb-3 pt-1">
        <div className="relative">
          <Icon
            name="search"
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
          />
          <input
            type="search"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Name or number, e.g. Sabo or OP13-120"
            aria-label="Search cards to add"
            className="field pl-9!"
          />
        </div>
      </div>

      <div className="min-h-64 text-sm">
        {results.length > 0 ? (
          <ul className="divide-y divide-line rounded-lg border border-line">
            {results.slice(0, MAX_RESULTS).map((card) => {
              const ownedCopies = owned.get(card.cardNumber) ?? 0;
              const copies = Math.max(1, targetCopies(card.cardNumber) - ownedCopies);
              return (
                <li key={card.cardNumber} className="flex min-h-14 items-center gap-3 px-3 py-1.5">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={card.imageUrl} alt="" loading="lazy" className="h-14 w-10 shrink-0 rounded-sm object-cover" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{card.name}</span>
                    <span className="block truncate text-xs text-muted">
                      {card.cardNumber} · {card.rarity} · {formatPrice(card)}
                      {ownedCopies > 0 && ` · ${playsetLabel(ownedCopies, targetCopies(card.cardNumber))}`}
                    </span>
                  </span>
                  {inMissing.has(card.cardNumber) ? (
                    <span className="flex items-center gap-1.5 px-2 font-semibold text-sea">
                      <Icon name="check" className="h-4 w-4" />
                      In Missing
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
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          deferredQuery.trim() && <p className="py-8 text-center text-muted">No cards match. Try part of the name.</p>
        )}
        {results.length > MAX_RESULTS && (
          <p className="pt-3 text-muted">
            Showing {MAX_RESULTS} of {results.length}. Type more to narrow it down.
          </p>
        )}
      </div>
    </Modal>
  );
}
