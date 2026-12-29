"use client";

import { useState } from "react";
import type { CardActions } from "@/lib/collection-context";
import type { Card } from "@/lib/types";
import { Stepper } from "./Stepper";
import { Icon } from "./ui/icons";

/** Moves some or all of an owned card's copies between Collection and Sell. */
export function MoveCopies({ card, actions }: { card: Card; actions: CardActions }) {
  const [amount, setAmount] = useState(1);
  const owned = card.copiesAcquired;
  // The count can go down while this is open.
  const copies = Math.min(amount, owned);
  const isSelling = card.status === "selling";
  if (owned < 1) return null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-line pt-4">
      <p className="text-sm font-semibold">{isSelling ? "Keeping it?" : "Selling it?"}</p>
      <div className="flex flex-wrap gap-2 max-sm:w-full">
        {owned > 1 && (
          <Stepper label="Copies to move" value={copies} min={1} max={owned} onStep={setAmount} />
        )}
        <button
          type="button"
          onClick={() => {
            void actions.moveOwned(card, copies, isSelling ? "completed" : "selling");
            setAmount(1);
          }}
          className="btn btn-quiet flex-auto px-3!"
        >
          <Icon name="move" className="h-4 w-4 text-muted" />
          Move {copies} to {isSelling ? "Collection" : "Sell"}
        </button>
      </div>
    </div>
  );
}
