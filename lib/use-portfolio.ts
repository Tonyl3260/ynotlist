"use client";

import { useEffect, useMemo, useState } from "react";
import { resolveCatalogCard } from "./catalog";
import { useCollection } from "./collection-context";
import { lotsOf, newLotId } from "./lots";
import { holdingFromSaved, holdingsFromCards, type Holding } from "./portfolio";
import {
  PERSONAL,
  subscribeToHoldings,
  subscribeToPortfolios,
  writeHoldings,
  type NewHolding,
  type Portfolio,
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

/** Every portfolio's holdings, and the changes that can be made to them. */
export function usePortfolio() {
  const { uid, cards, loading, error: cardsError, actions, excludeAlts } = useCollection();
  const [custom, setCustom] = useState<Portfolio[] | null>(null);
  const [saved, setSaved] = useState<SavedHolding[] | null>(null);
  const [error, setError] = useState<Error | null>(null);
  useEffect(() => subscribeToPortfolios(uid, setCustom, setError), [uid]);
  useEffect(() => subscribeToHoldings(uid, setSaved, setError), [uid]);

  const portfolios = useMemo<Portfolio[]>(
    () => [{ id: PERSONAL, name: "Personal Collection" }, ...(custom ?? [])],
    [custom]
  );
  const holdings = useMemo(() => {
    const known = new Set(portfolios.map((p) => p.id));
    return [...holdingsFromCards(cards), ...(saved ?? []).filter((h) => known.has(h.portfolioId)).map(holdingFromSaved)];
  }, [cards, saved, portfolios]);

  const holdingActions = useMemo(() => {
    /** Owned copies of a catalog card go to Collection. */
    const addOwned = (version: CatalogCard, lot: Lot, from?: { id: string; left: NewHolding | null }) =>
      actions.addVersion(version, lot.quantity, excludeAlts && version.isAltArt, lot, from);

    const toNewHolding = (h: Holding, portfolioId: string, quantity: number, details: HoldingDetails = h): NewHolding => ({
      portfolioId,
      productId: h.productId!,
      set: h.set!,
      name: h.name,
      cardNumber: h.cardNumber,
      imageUrl: h.imageUrl,
      quantity,
      ...cleanDetails(details),
    });

    return {
      async add(portfolioId: string, card: CatalogCard | ExtraCard, quantity: number, details: HoldingDetails) {
        const version = portfolioId === PERSONAL ? resolveCatalogCard({ productId: card.productId ?? undefined }) : null;
        if (version) {
          await addOwned(version, { id: newLotId(), quantity, ...cleanDetails(details) });
          return;
        }
        const { productId, set, name, cardNumber, imageUrl } = card;
        await writeHoldings(uid, [
          {
            holding: {
              portfolioId,
              productId: productId!,
              set,
              name,
              cardNumber,
              imageUrl,
              quantity,
              ...cleanDetails(details),
            },
          },
        ]);
      },

      /** `keepRest` leaves the other copies as they were when the quantity goes down, instead of removing them. */
      async save(h: Holding, quantity: number, details: HoldingDetails, keepRest: boolean) {
        const rest = keepRest ? Math.max(0, h.quantity - quantity) : 0;
        if (h.source.type === "holding") {
          const { id } = h.source;
          await writeHoldings(uid, [
            { id, holding: toNewHolding(h, h.portfolioId, quantity, details) },
            ...(rest > 0 ? [{ holding: toNewHolding(h, h.portfolioId, rest) }] : []),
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

      /** Takes copies out of one portfolio and puts them in another, in one write. */
      async move(h: Holding, portfolioId: string, quantity: number) {
        const left = h.quantity - quantity;
        if (h.source.type === "card") {
          const { card, lotId } = h.source;
          const lots = lotsOf(card).flatMap((l) =>
            l.id !== lotId ? [l] : left > 0 ? [{ ...l, quantity: left }] : []
          );
          await actions.saveOwned(card, card.copiesAcquired - quantity, lots, toNewHolding(h, portfolioId, quantity));
          return;
        }
        const { id } = h.source;
        const leftover = left > 0 ? toNewHolding(h, h.portfolioId, left) : null;
        const version = portfolioId === PERSONAL ? resolveCatalogCard({ productId: h.productId ?? undefined }) : null;
        if (version) {
          await addOwned(version, { id: newLotId(), quantity, ...cleanDetails(h) }, { id, left: leftover });
        } else {
          await writeHoldings(uid, [{ id, holding: leftover }, { holding: toNewHolding(h, portfolioId, quantity) }]);
        }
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
    uid,
    portfolios,
    holdings,
    loading: !cardsError && !error && (loading || custom === null || saved === null),
    error: cardsError ?? error,
    actions: holdingActions,
  };
}

export type HoldingActions = ReturnType<typeof usePortfolio>["actions"];
