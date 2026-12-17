"use client";

import { useState } from "react";
import { DON_SIZE, donCards } from "@/lib/decks";
import { formatPrice } from "@/lib/tcgplayer";
import { useProgressiveList } from "@/lib/use-progressive-list";
import { Icon } from "../ui/icons";
import { Modal } from "../ui/Modal";

const STEP =
  "press flex h-8 flex-1 items-center justify-center rounded-md bg-raised hover:bg-hover disabled:opacity-40 touch:h-11";

/** Picks the deck's DON!! cards. Any mix of designs, up to 10 in all. */
export function DonPicker({
  don,
  owned,
  onCount,
  onClose,
}: {
  /** Card number -> copies in the deck. */
  don: Record<string, number>;
  owned: Map<string, number>;
  onCount: (cardNumber: string, count: number) => void;
  onClose: () => void;
}) {
  const [search, setSearch] = useState("");
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = donCards.filter((c) => {
    const text = `${c.name} ${c.set}`.toLowerCase();
    return words.every((w) => text.includes(w));
  });
  const limit = useProgressiveList(shown.length, search);
  const left = DON_SIZE - Object.values(don).reduce((sum, n) => sum + n, 0);

  return (
    <Modal
      title="DON!! cards"
      description={`${DON_SIZE - left}/${DON_SIZE} picked. Click a picture to fill the rest with it.`}
      width="sm:max-w-4xl"
      onClose={onClose}
    >
      <div className="sticky top-0 z-20 bg-surface pb-3 pt-1">
        <div className="relative">
          <Icon
            name="search"
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Name or set, e.g. Luffy or PRB02"
            aria-label="Search DON!! cards"
            className="field pl-9!"
          />
        </div>
      </div>
      <div className="min-h-80">
        {shown.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted">No DON!! cards match. Try part of the name, or a set.</p>
        ) : (
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {shown.slice(0, limit).map((c) => {
              const count = don[c.cardNumber] ?? 0;
              const have = owned.get(c.cardNumber) ?? 0;
              return (
                <li key={c.cardNumber} className={`rounded-lg p-1.5 text-xs ${count > 0 ? "ring-2 ring-straw" : ""}`}>
                  <button
                    type="button"
                    onClick={() => onCount(c.cardNumber, count + left)}
                    disabled={left <= 0}
                    title={c.name}
                    className="block w-full rounded-md text-left"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={c.imageUrl}
                      alt=""
                      loading="lazy"
                      className="aspect-[5/7] w-full rounded-md bg-raised object-cover"
                    />
                    <span className="mt-1.5 block truncate font-semibold">{c.name}</span>
                    <span className="block truncate text-muted">
                      {c.set} · {have > 0 ? <span className="font-semibold text-sea">Own {have}</span> : formatPrice(c)}
                    </span>
                  </button>
                  <div className="mt-1.5 flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onCount(c.cardNumber, count - 1)}
                      disabled={count === 0}
                      aria-label={`Take out one ${c.name}`}
                      className={STEP}
                    >
                      <Icon name="minus" className="h-3.5 w-3.5" />
                    </button>
                    <span
                      aria-label={`${count} in the deck`}
                      className={`w-6 text-center font-display text-lg font-bold ${count > 0 ? "text-straw" : "text-muted"}`}
                    >
                      {count}
                    </span>
                    <button
                      type="button"
                      onClick={() => onCount(c.cardNumber, count + 1)}
                      disabled={left <= 0}
                      aria-label={`Add one ${c.name}`}
                      className={STEP}
                    >
                      <Icon name="plus" className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Modal>
  );
}
