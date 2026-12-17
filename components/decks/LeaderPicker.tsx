"use client";

import { useState } from "react";
import { colorsOf } from "@/lib/catalog";
import { deckLeaders } from "@/lib/decks";
import type { CatalogCard } from "@/lib/types";
import { useOwnedCopies } from "@/lib/use-owned-copies";
import { COLOR_HEX, ColorDot } from "../ColorDot";
import { Icon } from "../ui/icons";
import { Modal } from "../ui/Modal";
import { DeckColors } from "./DeckColors";

export function LeaderPicker({
  title,
  onPick,
  onClose,
}: {
  title: string;
  onPick: (leader: CatalogCard) => void;
  onClose: () => void;
}) {
  const { owned } = useOwnedCopies();
  const [search, setSearch] = useState("");
  const [color, setColor] = useState("");
  const q = search.trim().toLowerCase();
  const leaders = deckLeaders.filter(
    (c) =>
      (!color || colorsOf(c).includes(color)) &&
      (!q || c.name.toLowerCase().includes(q) || c.cardNumber.toLowerCase().includes(q))
  );

  return (
    <Modal title={title} description="Its colors decide which cards the deck can have." width="sm:max-w-3xl" onClose={onClose}>
      <div className="sticky top-0 z-20 space-y-2 bg-surface pb-3 pt-1">
        <div className="relative">
          <Icon
            name="search"
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Name or number, e.g. Luffy or OP01-001"
            aria-label="Search leaders"
            className="field pl-9!"
          />
        </div>
        <div role="group" aria-label="Color" className="flex flex-wrap gap-1">
          {Object.keys(COLOR_HEX).map((c) => (
            <button
              key={c}
              type="button"
              aria-pressed={color === c}
              onClick={() => setColor(color === c ? "" : c)}
              className={`btn px-2.5! ${color === c ? "bg-hover text-straw" : "btn-bare"}`}
            >
              <ColorDot color={c} />
              {c}
            </button>
          ))}
        </div>
      </div>
      <div className="min-h-80">
        {leaders.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted">No leaders match. Try part of the name, or another color.</p>
        ) : (
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5">
            {leaders.map((c) => (
              <li key={c.cardNumber}>
                <button
                  type="button"
                  onClick={() => onPick(c)}
                  title={c.name}
                  className="block w-full rounded-lg p-1.5 text-left text-xs hover:bg-raised"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={c.imageUrl}
                    alt=""
                    loading="lazy"
                    className="aspect-[5/7] w-full rounded-md bg-raised object-cover"
                  />
                  <span className="mt-1.5 block truncate font-semibold">{c.name}</span>
                  <span className="flex items-center gap-1.5 text-muted">
                    <DeckColors card={c} />
                    {c.cardNumber}
                  </span>
                  {(owned.get(c.cardNumber) ?? 0) > 0 && <span className="block font-semibold text-sea">Owned</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  );
}
