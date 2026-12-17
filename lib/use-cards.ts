"use client";

import { useEffect, useState } from "react";
import { subscribeToCards } from "./cards";
import type { Card } from "./types";

export function useCards(uid: string | undefined) {
  const [cards, setCards] = useState<Card[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    if (!uid) return;
    const unsubscribe = subscribeToCards(
      uid,
      (next) => {
        setCards(next);
        setLoading(false);
      },
      (err) => {
        setError(err);
        setLoading(false);
      }
    );
    return unsubscribe;
  }, [uid]);

  if (!uid) {
    return { cards: [], loading: false, error: null };
  }
  return { cards, loading, error };
}
