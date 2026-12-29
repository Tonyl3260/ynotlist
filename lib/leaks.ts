"use client";

import { useEffect, useState } from "react";
import type { Reveal, Reveals, WaitingCard } from "./leak-rules";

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
  /** Set if `revealedOn` is the day it was shown. */
  isRevealDate?: boolean;
  /** When our check first found it, as an ISO time. Missing on cards from before this was kept. */
  addedAt?: string;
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
  /** ISO time. Missing in files from before the checks ran more than once a day. */
  checkedAt?: string;
  /** YYYY-MM-DD. For copies of the app that were open before `checkedAt`. */
  checkedOn: string;
  /** Next one out first. Only sets with a leaked card. */
  sets: UpcomingSet[];
  /** Only used by the check. */
  waiting?: WaitingCard[];
  /** Set code -> the day it left the Leaks page. */
  retired?: Record<string, string>;
}

/** Public, and only holds card details. Written every hour by .github/workflows/update-leaks.yml. */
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

const checkedAt = (file: LeaksFile) => file.checkedAt ?? `${file.checkedOn}T00:00:00.000Z`;
/** When the list was last checked. */
export const lastChecked = (file: LeaksFile): Date => new Date(checkedAt(file));

const SEEN_KEY = "ynotlist:leaks-seen";
/** The check the last visit saw, read once, so cards stay new until the app is opened again. */
let seenLastVisit: string | null | undefined;

function readSeen(): string | null {
  if (seenLastVisit === undefined) {
    try {
      seenLastVisit = localStorage.getItem(SEEN_KEY);
    } catch {
      seenLastVisit = null;
    }
  }
  return seenLastVisit;
}

/**
 * Tells which cards were found since the last visit on this device. Null on
 * the first one. It compares with the check that visit saw, not its time: the
 * list can reach the page a few minutes after the check.
 */
export function useNewSinceVisit(file: LeaksFile | null): ((card: LeakedCard) => boolean) | null {
  const [seen] = useState(readSeen);
  useEffect(() => {
    if (!file) return;
    try {
      localStorage.setItem(SEEN_KEY, checkedAt(file));
    } catch {
      // Storage unavailable, so every visit is the first.
    }
  }, [file]);
  return seen ? (card) => (card.addedAt ?? card.revealedOn) > seen : null;
}

let revealsRequest: Promise<Reveals> | null = null;

/** What was kept from a released card's leak. Null if there's nothing, or until it has loaded. */
export function useReveal(cardNumber: string | undefined): Reveal | null {
  const [reveals, setReveals] = useState<Reveals | null>(null);
  useEffect(() => {
    let current = true;
    revealsRequest ??= fetch(`${LEAKS_BASE}reveals.json`).then((res) => (res.ok ? (res.json() as Promise<Reveals>) : {}));
    revealsRequest.then(
      (loaded) => current && setReveals(loaded),
      // An extra, so the popout just goes without it. The next one tries again.
      () => (revealsRequest = null)
    );
    return () => {
      current = false;
    };
  }, []);
  return (cardNumber && reveals?.[cardNumber]) || null;
}
