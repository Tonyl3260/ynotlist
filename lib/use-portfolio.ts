"use client";

import { useEffect, useMemo, useState } from "react";
import { resolveCatalogCard } from "./catalog";
import { useCollection } from "./collection-context";
import { lotsOf, newLotId } from "./lots";
import { holdingFromSaved, holdingsFromCards, type Holding } from "./portfolio";
import {
  PERSONAL,
  subscribeToHoldings,
  writeHoldings,
  type NewHolding,
  type SavedHolding,
} from "./portfolio-store";
import type { CatalogCard, ExtraCard, HoldingDetails, Lot } from "./types";

/** Only the fields that were filled in: Firestore rejects undefined ones. */
function cleanDetails({ addedOn, pricePaid, condition, notes }: HoldingDetails): HoldingDetails {
  return {
    addedOn,
    ...(pricePaid !== undefined ? { pricePaid } : {}),
    ...(condition ? { condition } : {}),
    ...(notes ? { notes } : {}),
  };
}

const versionOf = (productId: number | null) => resolveCatalogCard({ productId: productId ?? undefined });

/** Whether a row is outside Collection and could be in it: the catalog has the card. */
export const canMoveToCollection = (h: Holding): boolean => h.source.type === "holding" && versionOf(h.productId) !== null;

/** Every copy you have, in Collection, Incoming, Sell or outside them, and the changes that can be made to them. */
export function usePortfolio() {
  const { uid, cards, loading, error: cardsError, actions, excludeAlts } = useCollection();
  const [saved, setSaved] = useState<SavedHolding[] | null>(null);
  const [error, setError] = useState<Error | null>(null);
  useEffect(() => subscribeToHoldings(uid, setSaved, setError), [uid]);

  const holdings = useMemo(() => [...holdingsFromCards(cards), ...(saved ?? []).map(holdingFromSaved)], [cards, saved]);

  const holdingActions = useMemo(() => {
    /** Owned copies of a catalog card go to Collection. */
    const addOwned = (version: CatalogCard, lot: Lot, fromHolding?: string) =>
      actions.addVersion(version, lot.quantity, excludeAlts && version.isAltArt, lot, fromHolding);

    return {
      async add(card: CatalogCard | ExtraCard, quantity: number, details: HoldingDetails) {
        const version = versionOf(card.productId);
        if (version) {
          await addOwned(version, { id: newLotId(), quantity, ...cleanDetails(details) });
          return;
        }
        const { productId, set, name, cardNumber, imageUrl } = card;
        const holding: NewHolding = {
          portfolioId: PERSONAL,
          productId: productId!,
          set,
          name,
          cardNumber,
          imageUrl,
          quantity,
          ...cleanDetails(details),
        };
        await writeHoldings(uid, [{ holding }]);
      },

      /** `keepRest` leaves the other copies as they were when the quantity goes down, instead of removing them. */
      async save(h: Holding, quantity: number, details: HoldingDetails, keepRest: boolean) {
        const rest = keepRest ? Math.max(0, h.quantity - quantity) : 0;
        if (h.source.type === "holding") {
          const { id, portfolioId } = h.source;
          const withDetails = (copies: number, changed: HoldingDetails): NewHolding => ({
            portfolioId,
            productId: h.productId!,
            set: h.set!,
            name: h.name,
            cardNumber: h.cardNumber,
            imageUrl: h.imageUrl,
            quantity: copies,
            ...cleanDetails(changed),
          });
          await writeHoldings(uid, [
            { id, holding: withDetails(quantity, details) },
            ...(rest > 0 ? [{ holding: withDetails(rest, h) }] : []),
          ]);
          return;
        }
        const { card, lotId } = h.source;
        const lot: Lot = { id: lotId ?? newLotId(), quantity, ...cleanDetails(details) };
        const lots = lotId
          ? lotsOf(card).flatMap((l) =>
              l.id !== lotId ? [l] : rest > 0 ? [lot, { ...l, id: newLotId(), quantity: rest }] : [lot]
            )
          : [...lotsOf(card), lot];
        await actions.saveOwned(card, card.copiesAcquired - h.quantity + quantity + rest, lots);
      },

      /** Moves a row that's outside Collection into it, with its details. */
      async moveToCollection(h: Holding) {
        const version = versionOf(h.productId);
        if (h.source.type !== "holding" || !version) return;
        await addOwned(version, { id: newLotId(), quantity: h.quantity, ...cleanDetails(h) }, h.source.id);
      },

      async remove(h: Holding) {
        if (h.source.type === "holding") {
          await writeHoldings(uid, [{ id: h.source.id, holding: null }]);
          return;
        }
        const { card, lotId } = h.source;
        await actions.saveOwned(
          card,
          card.copiesAcquired - h.quantity,
          lotsOf(card).filter((l) => l.id !== lotId)
        );
      },
    };
  }, [uid, actions, excludeAlts]);

  return {
    holdings,
    loading: !cardsError && !error && (loading || saved === null),
    error: cardsError ?? error,
    actions: holdingActions,
  };
}

export type HoldingActions = ReturnType<typeof usePortfolio>["actions"];
