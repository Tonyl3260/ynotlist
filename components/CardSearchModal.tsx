"use client";

import { useDeferredValue, useMemo, useState, type ReactNode } from "react";
import { catalogCardId } from "@/lib/catalog";
import { formatPrice } from "@/lib/tcgplayer";
import type { CatalogCard } from "@/lib/types";
import { Modal } from "./ui/Modal";
import { SearchBox } from "./ui/SearchBox";

const MAX_RESULTS = 50;

/** Search for single cards to add to a list. Each result ends with that list's own controls. */
export function CardSearchModal<T extends CatalogCard>({
  description,
  search,
  note,
  controls,
  onOpen,
  onClose,
}: {
  description: string;
  /** Not a new function on every render. */
  search: (query: string) => T[];
  /** Shown after the card's number, rarity and price. */
  note: (card: T) => string | null;
  controls: (card: T) => ReactNode;
  /** Makes a result's picture and name a button. */
  onOpen?: (card: T) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const results = useMemo(() => (deferredQuery.trim() ? search(deferredQuery) : []), [search, deferredQuery]);

  return (
    <Modal title="Search cards to add" description={description} width="sm:max-w-2xl" onClose={onClose}>
      <div className="sticky top-0 z-10 bg-surface pb-3 pt-1">
        <SearchBox
          autoFocus
          value={query}
          onChange={setQuery}
          placeholder="Name, number or set, e.g. Sabo OP13"
          label="Search cards to add"
        />
      </div>

      <div className="min-h-64 text-sm">
        {results.length > 0 ? (
          <ul className="divide-y divide-line rounded-lg border border-line">
            {results.slice(0, MAX_RESULTS).map((card) => (
              <li key={catalogCardId(card)} className="flex min-h-14 items-center gap-3 px-3 py-1.5">
                {onOpen ? (
                  <button
                    type="button"
                    onClick={() => onOpen(card)}
                    className="-ml-1.5 flex min-w-0 flex-1 items-center gap-3 rounded-md p-1.5 text-left hover:bg-raised"
                  >
                    <CardSummary card={card} note={note(card)} />
                  </button>
                ) : (
                  <CardSummary card={card} note={note(card)} />
                )}
                {controls(card)}
              </li>
            ))}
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

function CardSummary({ card, note }: { card: CatalogCard; note: string | null }) {
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={card.imageUrl} alt="" loading="lazy" className="h-14 w-10 shrink-0 rounded-sm object-cover" />
      <span className="min-w-0 flex-1">
        <span title={card.name} className="line-clamp-2 font-medium">
          {card.name}
        </span>
        <span className="block truncate text-xs text-muted">
          {[card.cardNumber, card.rarity, formatPrice(card), note].filter(Boolean).join(" · ")}
        </span>
      </span>
    </>
  );
}
