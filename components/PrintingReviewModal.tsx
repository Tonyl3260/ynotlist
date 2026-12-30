"use client";

import { useState } from "react";
import type { PrintingUpdate } from "@/lib/cards";
import { catalogCardId, type PrintingReview } from "@/lib/catalog";
import { formatPrice } from "@/lib/tcgplayer";
import { SECTIONS, type Card, type CatalogCard } from "@/lib/types";
import { Modal } from "./ui/Modal";
import { Select } from "./ui/Select";

interface PrintingReviewModalProps {
  review: PrintingReview;
  onConfirm: (updates: PrintingUpdate[]) => void;
  onCancel: () => void;
}

function describePrinting(c: CatalogCard): string {
  return `${c.name} · ${c.set} · ${formatPrice(c)}`;
}

function whereSaved(card: Card): string {
  if (card.status === "completed") return "Collection";
  if (card.status === "selling") return "Sell";
  if (card.status === "incoming") return "Incoming";
  return SECTIONS.find((s) => s.id === card.section)?.label ?? "Rebuy on Dip";
}

function attachIds(card: Card, to: CatalogCard): PrintingUpdate {
  return { cardId: card.id, productId: to.productId ?? undefined, printingKey: to.printingKey };
}

/** Pasted cards keep their own name and picture. */
function switchPrinting(card: Card, to: CatalogCard): PrintingUpdate {
  if (!card.imageUrl) return attachIds(card, to);
  return { ...attachIds(card, to), name: to.name, imageUrl: to.imageUrl };
}

export function PrintingReviewModal({ review, onConfirm, onCancel }: PrintingReviewModalProps) {
  // Undecided cards stay as they are and are offered again.
  const [choices, setChoices] = useState<Record<string, string>>({});

  const updates: PrintingUpdate[] = [
    ...review.confirmed.map(({ card, to }) => attachIds(card, to)),
    ...review.unclear.flatMap(({ card, options }) => {
      const chosen = options.find((o) => catalogCardId(o) === choices[card.id]);
      return chosen ? [switchPrinting(card, chosen)] : [];
    }),
  ];

  return (
    <Modal
      title="Review printings"
      description="Nothing changes until you save. Owned and wanted counts stay the same."
      width="sm:max-w-2xl"
      onClose={onCancel}
      footer={(close) => (
        <div className="flex flex-wrap items-center justify-end gap-2">
          {updates.length === 0 && <p className="mr-auto text-sm text-muted">Pick a printing for at least one card.</p>}
          <button type="button" onClick={close} className="btn btn-bare">
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onConfirm(updates)}
            disabled={updates.length === 0}
            className="btn btn-primary"
          >
            Save {updates.length} card{updates.length === 1 ? "" : "s"}
          </button>
        </div>
      )}
    >
      <div className="space-y-6 text-sm">
          {review.unclear.length > 0 && (
            <section>
              <h3 className="font-semibold">Unclear: choose the printing ({review.unclear.length})</h3>
              <ul className="mt-1 divide-y divide-line rounded-lg border border-line">
                {review.unclear.map(({ card, options }) => (
                  <li key={card.id} className="px-3 py-2">
                    <p>
                      {card.name || "Untitled card"}{" "}
                      <span className="text-muted">
                        {card.cardNumber} · {whereSaved(card)}
                      </span>
                    </p>
                    {options.length === 0 ? (
                      <p className="text-xs text-muted">Not in the catalog. This card stays as it is.</p>
                    ) : (
                      <Select
                        label={`Printing for ${card.name || card.cardNumber}`}
                        value={choices[card.id] ?? ""}
                        options={[
                          { value: "", label: "Leave as it is" },
                          ...options.map((o) => ({ value: catalogCardId(o), label: describePrinting(o) })),
                        ]}
                        onChange={(id) => setChoices((prev) => ({ ...prev, [card.id]: id }))}
                        className="mt-1"
                      />
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {review.confirmed.length > 0 && (
            <p className="text-muted">
              {review.confirmed.length} card{review.confirmed.length === 1 ? "" : "s"} with exactly one match. Saving
              records the exact printing; nothing else about them changes.
            </p>
          )}
      </div>
    </Modal>
  );
}
