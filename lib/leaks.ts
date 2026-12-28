"use client";

import { useEffect, useState } from "react";

/** One revealed card of a set that isn't out yet. */
export interface LeakedCard {
  cardNumber: string;
  /** With its version tags, like "Shanks (Alternate Art)". */
  name: string;
  /** Null for a card that's only on Bandai's page so far. */
  productId: number | null;
  rarity: string | null;
  /** "Leader", "Character", "Event" or "Stage". */
  type: string | null;
  color: string | null;
  cost: string | null;
  life: string | null;
  power: string | null;
  counter: number | null;
  attribute: string | null;
  subTypes: string | null;
  cardText: string | null;
  /** Bandai's or TCGplayer's picture. Null until they have one. */
  imageUrl: string | null;
  /** Until then, our small copy of the one shown with the reveal, like "images/EB06-043-0bff852a06.webp". */
  image?: string;
  /** YYYY-MM-DD: the day it was first shown, or else listed on TCGplayer. */
  revealedOn: string;
}

export interface UpcomingSet {
  /** "EB06", as in the catalog. */
  code: string;
  name: string;
  /** YYYY-MM-DD */
  releasedOn: string;
  /** Newest first. */
  cards: LeakedCard[];
}

export interface LeaksFile {
  /** YYYY-MM-DD */
  checkedOn: string;
  /** Next one out first. */
  sets: UpcomingSet[];
}

/** Public, and only holds card details. Written daily by .github/workflows/update-leaks.yml. */
const LEAKS_BASE = "https://raw.githubusercontent.com/Tonyl3260/ynotlist/leak-data/";
const LEAKS_URL = `${LEAKS_BASE}leaks.json`;

export const leakPicture = (card: LeakedCard): string | null => card.imageUrl ?? (card.image ? LEAKS_BASE + card.image : null);

/** `file` is null until it has loaded. */
export function useLeaks(): { file: LeaksFile | null; failed: boolean; retry: () => void } {
  const [file, setFile] = useState<LeaksFile | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    fetch(LEAKS_URL)
      .then((res) => {
        if (!res.ok) throw new Error(`Leaks: ${res.status}`);
        return res.json() as Promise<LeaksFile>;
      })
      .then((loaded) => current && setFile(loaded))
      .catch(() => current && setFailed(true));
    return () => {
      current = false;
    };
  }, [attempt]);

  return {
    file,
    failed,
    retry: () => {
      setFailed(false);
      setAttempt((n) => n + 1);
    },
  };
}
