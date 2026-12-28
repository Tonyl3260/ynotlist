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
  /** From Bandai's page for the set. Null until they post one. */
  imageUrl: string | null;
  /** YYYY-MM-DD: the day it was first listed, or of an earlier post that shows it. */
  revealedOn: string;
  /** The post on X that shows it, if one is listed. */
  postId?: string;
}

/** A post on X that shows a card, from data/leak-posts.txt. */
export interface LeakPost {
  id: string;
  url: string;
  /** Their handle, without the @. */
  author: string;
  text: string | null;
  cardNumber: string | null;
  /** "EB06", or null if the post doesn't say. */
  set: string | null;
  /** ISO date and time. */
  postedAt: string;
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
  /** Newest first. Not in lists saved before posts were added. */
  posts?: LeakPost[];
}

/** Public, and only holds card details. Written daily by .github/workflows/update-leaks.yml. */
const LEAKS_URL = "https://raw.githubusercontent.com/Tonyl3260/ynotlist/leak-data/leaks.json";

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
