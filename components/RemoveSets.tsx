"use client";

import { useMemo, useState } from "react";
import { groupCardsBySets, type SetGroup } from "@/lib/catalog";
import { useCollection } from "@/lib/collection-context";
import type { Card } from "@/lib/types";
import { Icon } from "./ui/icons";
import { Modal } from "./ui/Modal";

const countLabel = (n: number) => `${n} card${n === 1 ? "" : "s"}`;

const RARITY_NAMES: Record<string, string> = {
  L: "Leader (L)",
  C: "Common (C)",
  UC: "Uncommon (UC)",
  R: "Rare (R)",
};

/** Takes sets, or one rarity of a set, off Missing Playables: pick, then confirm, then Undo in the toast. */
export function RemoveSets({ cards }: { cards: Card[] }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="btn btn-danger-quiet">
        <Icon name="trash" className="h-4 w-4" />
        Remove sets
      </button>
      {open && <RemoveSetsDialog cards={cards} onClose={() => setOpen(false)} />}
    </>
  );
}

/** A checkbox for several cards at once: ticked, empty, or a dash when only some are picked. */
function GroupCheckbox({
  cards,
  picked,
  onPick,
  label,
}: {
  cards: Card[];
  picked: Set<string>;
  onPick: (cards: Card[], on: boolean) => void;
  label: string;
}) {
  const count = cards.filter((c) => picked.has(c.id)).length;
  const all = count === cards.length;
  return (
    <input
      type="checkbox"
      ref={(el) => {
        if (el) el.indeterminate = count > 0 && !all;
      }}
      checked={all}
      onChange={() => onPick(cards, !all)}
      aria-label={label}
      className="h-[1.125rem] w-[1.125rem] shrink-0"
    />
  );
}

function SetRow({
  set,
  picked,
  onPick,
}: {
  set: SetGroup;
  picked: Set<string>;
  onPick: (cards: Card[], on: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const count = set.cards.filter((c) => picked.has(c.id)).length;
  return (
    <li>
      <div className="flex items-center hover:bg-raised">
        <label className="flex min-h-11 items-center pl-3 pr-2 touch:min-h-12">
          <GroupCheckbox
            cards={set.cards}
            picked={picked}
            onPick={onPick}
            label={`Remove all of ${set.setCode} ${set.setName}`}
          />
        </label>
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          className="flex min-h-11 min-w-0 flex-1 items-center gap-3 pl-1 pr-3 text-left touch:min-h-12"
        >
          <span className="w-12 shrink-0 font-semibold">{set.setCode}</span>
          <span className="min-w-0 flex-1 truncate">{set.setName}</span>
          <span className={`shrink-0 ${count > 0 ? "font-semibold text-ribbon" : "text-muted"}`}>
            {count > 0 ? `${count} of ${set.cards.length}` : countLabel(set.cards.length)}
          </span>
          <Icon
            name="chevron"
            className={`h-4 w-4 text-muted transition-transform duration-150 ease-out ${open ? "rotate-180" : ""}`}
          />
        </button>
      </div>
      {open && (
        <ul className="bg-ink py-1">
          {set.rarities.map(({ rarity, cards }) => (
            <li key={rarity}>
              <label className="flex min-h-9 items-center gap-3 pl-11 pr-10 hover:bg-raised touch:min-h-11">
                <GroupCheckbox
                  cards={cards}
                  picked={picked}
                  onPick={onPick}
                  label={`Remove ${rarity} from ${set.setCode}`}
                />
                <span className="flex-1 font-semibold">{RARITY_NAMES[rarity] ?? rarity}</span>
                <span className="text-muted">{countLabel(cards.length)}</span>
              </label>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

function RemoveSetsDialog({ cards, onClose }: { cards: Card[]; onClose: () => void }) {
  const { actions } = useCollection();
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [confirming, setConfirming] = useState(false);
  const sets = useMemo(() => groupCardsBySets(cards), [cards]);
  const toRemove = cards.filter((c) => picked.has(c.id));
  const count = countLabel(toRemove.length);

  function pick(changed: Card[], on: boolean) {
    const next = new Set(picked);
    for (const c of changed) {
      if (on) next.add(c.id);
      else next.delete(c.id);
    }
    setPicked(next);
  }

  if (!confirming) {
    return (
      <Modal
        key="pick"
        title="Remove from Missing Playables"
        description="Tick a whole set, or open it to pick rares, SR or SEC. Wishlist and Completed stay as they are."
        width="sm:max-w-2xl"
        onClose={onClose}
        footer={(close) => (
          <div className="flex justify-end gap-2">
            <button type="button" onClick={close} className="btn btn-bare">
              Cancel
            </button>
            <button
              type="button"
              onClick={() => setConfirming(true)}
              disabled={toRemove.length === 0}
              className="btn btn-primary"
            >
              {toRemove.length === 0 ? "Choose a set" : `Continue with ${count}`}
            </button>
          </div>
        )}
      >
        <div className="-mx-2 flex">
          <button
            type="button"
            onClick={() => setPicked(new Set(sets.flatMap((s) => s.cards.map((c) => c.id))))}
            className="btn btn-bare px-2!"
          >
            Select all
          </button>
          <button
            type="button"
            onClick={() => setPicked(new Set())}
            disabled={picked.size === 0}
            className="btn btn-bare px-2!"
          >
            Select none
          </button>
        </div>
        <ul className="mt-1 divide-y divide-line overflow-hidden rounded-lg border border-line text-sm">
          {sets.map((s) => (
            <SetRow key={s.setCode} set={s} picked={picked} onPick={pick} />
          ))}
        </ul>
      </Modal>
    );
  }

  return (
    <Modal
      key="confirm"
      title={`Remove ${count}?`}
      description="They leave Missing Playables only. You can undo right after, or import them again later."
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => setConfirming(false)} className="btn btn-bare">
            Back
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              void actions.removeMany(toRemove);
            }}
            className="btn btn-danger"
          >
            Remove {count}
          </button>
        </div>
      }
    >
      <ul className="space-y-1 text-sm">
        {sets.map((s) => {
          const parts = s.rarities
            .map(({ rarity, cards: group }) => ({ rarity, n: group.filter((c) => picked.has(c.id)).length }))
            .filter((p) => p.n > 0);
          if (parts.length === 0) return null;
          return (
            <li key={s.setCode} className="flex gap-3">
              <span className="w-12 shrink-0 font-semibold">{s.setCode}</span>
              <span className="min-w-0 flex-1 truncate text-muted">{s.setName}</span>
              <span className="shrink-0">{parts.map((p) => `${p.n} ${p.rarity}`).join(", ")}</span>
            </li>
          );
        })}
      </ul>
    </Modal>
  );
}
