"use client";

import { FirebaseError } from "firebase/app";
import { useCallback, type ReactNode } from "react";
import { resolveCatalogCard } from "@/lib/catalog";
import type { WatchedCard } from "@/lib/market-watch";
import { useToast } from "@/lib/toast-context";
import { EmptyState } from "./CardGrid";
import { CatalogPopout } from "./CatalogPopout";
import { PriceHistoryModal } from "./PriceHistoryModal";
import { Icon } from "./ui/icons";

/** Parts shared by the Notifications and Market Watch pages. */

const isRefused = (err: unknown) => err instanceof FirebaseError && err.code === "permission-denied";

/** Runs a save in the background, and says so if it fails. */
export function useSaveWarning() {
  const { showToast } = useToast();
  return useCallback(
    (work: Promise<void>, what = "That") =>
      void work.catch((err) =>
        showToast({
          message: isRefused(err)
            ? `${what} didn't save. The database refused it, so its rules may be out of date.`
            : `${what} didn't save. Check your connection and try again.`,
        })
      ),
    [showToast]
  );
}

export function LoadError({ title, error }: { title: string; error: Error }) {
  return (
    <EmptyState
      title={title}
      action={
        <button type="button" onClick={() => window.location.reload()} className="btn btn-primary">
          Reload
        </button>
      }
    >
      {isRefused(error)
        ? "The database refused to open this. Its rules may be out of date."
        : "Check your connection, then reload the page."}
    </EmptyState>
  );
}

/** A row that opens its card, with a delete button beside it. */
export function WatchedCardRow({
  card,
  highlighted = false,
  onOpen,
  deleteLabel,
  onDelete,
  children,
}: {
  card: WatchedCard;
  highlighted?: boolean;
  onOpen: () => void;
  deleteLabel: string;
  onDelete: () => void;
  children: ReactNode;
}) {
  return (
    <li className={`flex items-center gap-1 rounded-lg border border-line pr-1 ${highlighted ? "bg-raised" : "bg-surface"}`}>
      <button
        type="button"
        onClick={onOpen}
        className="flex min-w-0 flex-1 items-center gap-3 rounded-lg p-2 text-left transition-colors duration-(--duration-press) hover:bg-hover"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          // Some sealed products have no picture yet.
          src={card.imageUrl || undefined}
          alt=""
          loading="lazy"
          className="aspect-[5/7] w-11 shrink-0 rounded-sm bg-raised object-cover"
        />
        <span className="min-w-0 flex-1 text-sm">{children}</span>
      </button>
      <button
        type="button"
        onClick={onDelete}
        aria-label={`${deleteLabel}: ${card.name}`}
        title={deleteLabel}
        className="btn btn-danger-quiet btn-icon"
      >
        <Icon name="trash" className="h-4 w-4" />
      </button>
    </li>
  );
}

/** The card popout. Portfolio-only cards don't have one, so they open their price history. */
export function WatchedCardPopout({ card, onClose }: { card: WatchedCard; onClose: () => void }) {
  const printing = resolveCatalogCard({ productId: card.productId });
  return printing ? (
    <CatalogPopout key={card.productId} card={printing} onClose={onClose} />
  ) : (
    <PriceHistoryModal productId={card.productId} name={card.name} onClose={onClose} />
  );
}
