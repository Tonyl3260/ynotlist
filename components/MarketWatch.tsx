"use client";

import { FirebaseError } from "firebase/app";
import { useState } from "react";
import { deleteWatch, saveWatch, type WatchedCard } from "@/lib/market-watch";
import { useMarketWatch } from "@/lib/market-watch-context";
import { formatMoney, parsePrice } from "@/lib/tcgplayer";
import { useToast } from "@/lib/toast-context";
import { useLatestPrices } from "@/lib/use-prices";
import { Icon } from "./ui/icons";
import { Modal } from "./ui/Modal";

/** A bell that sets the price a card has to drop below for a notification. Give it the card's productId as its key. */
export function MarketWatch({
  card,
  catalogPrice,
  showLabel = false,
}: {
  card: WatchedCard;
  catalogPrice: number | null;
  /** Says what it is beside the bell, for where it isn't next to the price. */
  showLabel?: boolean;
}) {
  const { uid, watches } = useMarketWatch();
  const { showToast } = useToast();
  const [editing, setEditing] = useState(false);
  const watch = watches?.find((w) => w.productId === card.productId);
  const orWarn = (work: Promise<void>) =>
    void work.catch((err) =>
      showToast({
        message:
          err instanceof FirebaseError && err.code === "permission-denied"
            ? "Market watch didn't save. The database refused it, so its rules may be out of date."
            : "Market watch didn't save. Check your connection and try again.",
      })
    );

  const label = watch ? `Market watch: below ${formatMoney(watch.below)}. Change or stop it.` : "Market watch";
  return (
    <>
      <button
        type="button"
        onClick={() => setEditing(true)}
        aria-label={label}
        title={label}
        className={`btn btn-quiet shrink-0 ${showLabel ? "" : "btn-icon"}`}
      >
        <Icon name="bell" filled={!!watch} className={`h-4 w-4 ${watch ? "text-link" : showLabel ? "text-muted" : ""}`} />
        {showLabel && (watch ? `Below ${formatMoney(watch.below)}` : "Market watch")}
      </button>
      {editing && (
        <Modal title="Market watch" description={card.name} width="sm:max-w-sm" onClose={() => setEditing(false)}>
          <WatchForm
            current={watch?.below}
            productId={card.productId}
            catalogPrice={catalogPrice}
            onSave={(below) => {
              setEditing(false);
              orWarn(saveWatch(uid, card, below));
            }}
            onStop={
              watch &&
              (() => {
                setEditing(false);
                orWarn(deleteWatch(uid, card.productId));
              })
            }
          />
        </Modal>
      )}
    </>
  );
}

function WatchForm({
  current,
  productId,
  catalogPrice,
  onSave,
  onStop,
}: {
  current: number | undefined;
  productId: number;
  catalogPrice: number | null;
  onSave: (below: number) => void;
  /** Set when the card is already watched. */
  onStop?: () => void;
}) {
  const priceOf = useLatestPrices();
  // The price the watch is checked against, which can be newer than the catalog's.
  const price = priceOf?.(productId) ?? catalogPrice;
  const [text, setText] = useState(current?.toFixed(2) ?? "");
  const [error, setError] = useState("");

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const below = parsePrice(text);
        if (!below) setError("Enter a price, like 4.50.");
        else if (price !== null && price < below) {
          setError(`It's already below that, at ${formatMoney(price)}. Enter ${formatMoney(price)} or less.`);
        } else onSave(below);
      }}
      className="text-sm"
    >
      <label className="font-semibold">
        Notify me when it drops below ($)
        <input
          autoFocus
          inputMode="decimal"
          autoComplete="off"
          placeholder={price === null ? "0.00" : price.toFixed(2)}
          maxLength={12}
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="field mt-1 font-normal"
        />
      </label>
      <p role="alert" className="mt-1 text-loss empty:hidden">
        {error}
      </p>
      <p className="mt-1 text-xs text-muted">Prices update once a day.</p>
      <div className="mt-4 flex justify-between gap-2">
        {onStop && (
          <button type="button" onClick={onStop} className="btn btn-danger-quiet">
            Stop watching
          </button>
        )}
        <button type="submit" className="btn btn-primary ml-auto">
          {onStop ? "Save" : "Watch"}
        </button>
      </div>
    </form>
  );
}
