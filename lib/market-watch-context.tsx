"use client";

import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { subscribeToNews, type News } from "./announcements";
import { checkWatch, subscribeToMessages, subscribeToWatches, type Message, type Watch } from "./market-watch";
import { useLatestPrices } from "./use-prices";

interface MarketWatchValue {
  uid: string;
  /** Null until loaded. */
  watches: Watch[] | null;
  messages: Message[] | null;
  /** Announcements sent to every user. */
  news: News[] | null;
  /** Notifications of both kinds. */
  unread: number;
  error: Error | null;
}

const MarketWatchContext = createContext<MarketWatchValue | undefined>(undefined);

/**
 * Watched prices and the notifications about them. Prices are checked each
 * time the app is opened, and daily by scripts/send-notifications.ts, which
 * also sends the emails.
 */
export function MarketWatchProvider({ uid, children }: { uid: string; children: ReactNode }) {
  const [watches, setWatches] = useState<Watch[] | null>(null);
  const [messages, setMessages] = useState<Message[] | null>(null);
  const [news, setNews] = useState<News[] | null>(null);
  const [error, setError] = useState<Error | null>(null);
  useEffect(() => subscribeToWatches(uid, setWatches, setError), [uid]);
  useEffect(() => subscribeToMessages(uid, setMessages, setError), [uid]);
  useEffect(() => subscribeToNews(uid, setNews, setError), [uid]);

  const value = useMemo(
    () => ({
      uid,
      watches,
      messages,
      news,
      unread: [...(messages ?? []), ...(news ?? [])].filter((m) => !m.read).length,
      error,
    }),
    [uid, watches, messages, news, error]
  );
  return (
    <MarketWatchContext.Provider value={value}>
      {/* Only mounted when needed, since it downloads the price file. */}
      {watches && watches.length > 0 && <PriceChecker uid={uid} watches={watches} />}
      {children}
    </MarketWatchContext.Provider>
  );
}

function PriceChecker({ uid, watches }: { uid: string; watches: Watch[] }) {
  const priceOf = useLatestPrices();
  const checking = useRef(new Set<number>());

  useEffect(() => {
    if (!priceOf) return;
    for (const { productId, below, alerted } of watches) {
      const price = priceOf(productId);
      if (price === null || price < below === alerted || checking.current.has(productId)) continue;
      checking.current.add(productId);
      // If it fails, the next visit checks again.
      checkWatch(uid, productId, price)
        .catch(() => {})
        .finally(() => checking.current.delete(productId));
    }
  }, [uid, watches, priceOf]);

  return null;
}

export function useMarketWatch(): MarketWatchValue {
  const ctx = useContext(MarketWatchContext);
  if (!ctx) throw new Error("useMarketWatch must be used within MarketWatchProvider");
  return ctx;
}
