"use client";

import Link from "next/link";
import { useState } from "react";
import { deleteWatch, type WatchedCard } from "@/lib/market-watch";
import { useMarketWatch } from "@/lib/market-watch-context";
import { formatMoney } from "@/lib/tcgplayer";
import { useLatestPrices } from "@/lib/use-prices";
import { EmptyState } from "./CardGrid";
import { Loader } from "./Loader";
import { PageHeader } from "./PageHeader";
import { LoadError, useSaveWarning, WatchedCardPopout, WatchedCardRow } from "./WatchedCards";

/** Every card being watched, with its price now and the one it's watched for. */
export default function MarketWatchPage() {
  const { uid, watches, error } = useMarketWatch();
  const orWarn = useSaveWarning();
  const priceOf = useLatestPrices();
  const [openCard, setOpenCard] = useState<WatchedCard | null>(null);

  return (
    <>
      <PageHeader
        title="Market Watch"
        stats={watches?.length ? [{ value: String(watches.length), label: "watched" }] : []}
      />
      {error ? (
        <LoadError title="Your watched cards didn't load" error={error} />
      ) : !watches ? (
        <Loader />
      ) : watches.length === 0 ? (
        <EmptyState
          title="No watched cards yet"
          action={
            <Link href="/catalog" className="btn btn-primary">
              Find a card
            </Link>
          }
        >
          Open any card and choose Market watch. You&apos;ll get a notification when its price drops below the one you
          set.
        </EmptyState>
      ) : (
        <div className="mx-auto w-full max-w-3xl">
          <p className="text-sm text-muted">Prices update once a day. Open a card to change its price.</p>
          <ul className="mt-3 space-y-2">
            {watches.map((w) => {
              const price = priceOf?.(w.productId) ?? null;
              return (
                <WatchedCardRow
                  key={w.productId}
                  card={w}
                  onOpen={() => setOpenCard(w)}
                  deleteLabel="Stop watching"
                  onDelete={() => orWarn(deleteWatch(uid, w.productId))}
                >
                  <span className="block truncate font-semibold">{w.name}</span>
                  <span className="block text-muted">
                    {w.cardNumber} · Below {formatMoney(w.below)}
                    {price !== null && (
                      <>
                        {" "}
                        · Now{" "}
                        <span className={price < w.below ? "font-semibold text-sea" : ""}>{formatMoney(price)}</span>
                      </>
                    )}
                  </span>
                </WatchedCardRow>
              );
            })}
          </ul>
        </div>
      )}
      {openCard && <WatchedCardPopout card={openCard} onClose={() => setOpenCard(null)} />}
    </>
  );
}
