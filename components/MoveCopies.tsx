"use client";

import { useState } from "react";
import { OWNED_PLACES, type CardActions } from "@/lib/collection-context";
import type { Card, OwnedStatus } from "@/lib/types";
import { Stepper } from "./Stepper";
import { Icon } from "./ui/icons";

/** Collection, Incoming, then Sell: the same order as the Add buttons. */
const PLACES = Object.keys(OWNED_PLACES) as OwnedStatus[];

/** Moves some or all of an owned card's copies to Collection, Incoming or Sell: the same on all three. */
export function MoveCopies({ card, actions }: { card: Card; actions: CardActions }) {
  const [amount, setAmount] = useState(1);
  const owned = card.copiesAcquired;
  // The count can go down while this is open.
  const copies = Math.min(amount, owned);
  if (owned < 1 || card.status === "active") return null;
  const others = PLACES.filter((place) => place !== card.status);

  return (
    <div className="space-y-3 border-t border-line pt-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-semibold">Move copies</p>
        <Stepper label="Copies to move" value={copies} min={1} max={owned} onStep={setAmount} />
      </div>
      <div className="flex flex-wrap gap-2 *:flex-auto *:px-3">
        {others.map((place) => (
          <button
            key={place}
            type="button"
            onClick={() => {
              void actions.moveOwned(card, copies, place);
              setAmount(1);
            }}
            className="btn btn-quiet whitespace-nowrap"
          >
            <Icon name="move" className="h-4 w-4 text-muted" />
            Move {copies} to {OWNED_PLACES[place]}
          </button>
        ))}
      </div>
    </div>
  );
}
