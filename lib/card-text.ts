"use client";

import { useEffect, useState } from "react";
import type { CardTexts, CatalogCard } from "./types";

let request: Promise<CardTexts> | null = null;

/**
 * Every card's rules text. It's a separate download (see
 * scripts/catalog-files.ts), fetched the first time it's needed and then
 * kept for the visit.
 */
export function loadCardTexts(): Promise<CardTexts> {
  if (!request) {
    const loading = import("@/data/card-text.json").then((m) => m.default as CardTexts);
    // So the next try loads it again, e.g. once back online.
    loading.catch(() => {
      if (request === loading) request = null;
    });
    request = loading;
  }
  return request;
}

/** A card's rules text, or null if it has none. */
export function cardTextOf(texts: CardTexts, card: Pick<CatalogCard, "cardNumber" | "productId">): string | null {
  return (card.productId && texts.byProduct[card.productId]) || texts.byNumber[card.cardNumber] || null;
}

/** Every card's rules text. Null until it has loaded, and if it can't load. */
export function useCardTexts(): CardTexts | null {
  const [texts, setTexts] = useState<CardTexts | null>(null);
  useEffect(() => {
    let current = true;
    loadCardTexts().then(
      (loaded) => current && setTexts(loaded),
      () => {}
    );
    return () => {
      current = false;
    };
  }, []);
  return texts;
}
