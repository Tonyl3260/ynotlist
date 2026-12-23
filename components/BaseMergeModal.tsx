"use client";

import { useState } from "react";
import type { BaseMerge, BaseMergePlan } from "@/lib/catalog";
import { formatPrice } from "@/lib/tcgplayer";
import { toggled } from "./SetChecklist";
import { Modal } from "./ui/Modal";

interface BaseMergeModalProps {
  plan: BaseMergePlan;
  onConfirm: (merges: BaseMerge[]) => void;
  onClose: () => void;
}

function outcome({ keep, copiesWanted, copiesAcquired }: BaseMerge): string {
  const needed = copiesWanted - copiesAcquired;
  if (!keep) return "Enough owned, so removed";
  if (needed === 0) return "Moves to Collection";
  return `Need ${needed}`;
}

/** Shows what will change in Playset before anything does. */
export function BaseMergeModal({ plan, onConfirm, onClose }: BaseMergeModalProps) {
  // Unticked cards stay as they are and are offered again.
  const [skipped, setSkipped] = useState<Set<string>>(new Set());
  const approved = plan.merges.filter((m) => !skipped.has(m.base.cardNumber));

  return (
    <Modal
      title="Use one base version per card"
      description="Nothing changes until you approve. Only your Playset list is updated, and what you own stays the same."
      width="sm:max-w-2xl"
      onClose={onClose}
      footer={(close) => (
        <div className="flex flex-wrap items-center justify-end gap-2">
          {approved.length === 0 && <p className="mr-auto text-sm text-muted">Tick a card to update it.</p>}
          <button type="button" onClick={close} className="btn btn-bare">
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onConfirm(approved)}
            disabled={approved.length === 0}
            className="btn btn-primary"
          >
            Update {approved.length} card{approved.length === 1 ? "" : "s"}
          </button>
        </div>
      )}
    >
      <div className="space-y-6 text-sm">
        {plan.merges.length > 0 && (
          <ul className="divide-y divide-line rounded-lg border border-line">
            {plan.merges.map((merge) => (
              <li key={merge.base.cardNumber}>
                <label className="flex items-center gap-3 px-3 py-2 hover:bg-raised">
                  <input
                    type="checkbox"
                    checked={!skipped.has(merge.base.cardNumber)}
                    onChange={() => setSkipped(toggled(skipped, merge.base.cardNumber))}
                    className="h-[1.125rem] w-[1.125rem] shrink-0"
                    aria-label={`Update ${merge.base.name}`}
                  />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={merge.base.imageUrl} alt="" loading="lazy" className="h-14 w-10 shrink-0 rounded-sm object-cover" />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{merge.base.name}</span>
                    <span className="block text-xs text-muted">
                      {merge.base.cardNumber} · {formatPrice(merge.base)}
                    </span>
                    <span className="block text-xs text-muted">
                      {merge.cards.length > 1 ? `Merges ${merge.cards.length}: ` : "Replaces: "}
                      {merge.cards.map((c) => `${c.name || "Untitled card"} (need ${c.copiesWanted - c.copiesAcquired})`).join(", ")}
                    </span>
                  </span>
                  <span className="shrink-0 font-semibold">{outcome(merge)}</span>
                </label>
              </li>
            ))}
          </ul>
        )}
        {plan.noBase.length > 0 && (
          <section>
            <h3 className="font-semibold">No base version ({plan.noBase.length})</h3>
            <p className="text-muted">These stay as they are.</p>
            <ul className="mt-1">
              {plan.noBase.map((c) => (
                <li key={c.id}>
                  {c.name || "Untitled card"} <span className="text-muted">{c.cardNumber}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </Modal>
  );
}
