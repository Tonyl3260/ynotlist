"use client";

import { useMemo, useState } from "react";
import { BLOCK_1_TEXT, BLOCK_2_TEXT, blockForSetCode, CARD_RARITIES } from "@/lib/blocks";
import { groupCardsBySets, type SetGroup } from "@/lib/catalog";
import { useCollection } from "@/lib/collection-context";
import { setPrefixFromCardNumber } from "@/lib/excluded-sets";
import { cardImageSrc, type Card } from "@/lib/types";
import { Icon } from "./ui/icons";
import { Modal } from "./ui/Modal";
import { Select } from "./ui/Select";

const countLabel = (n: number) => `${n} card${n === 1 ? "" : "s"}`;
const FAN_SIZE = 3;

const RARITY_NAMES: Record<string, string> = {
  L: "Leaders",
  C: "Commons",
  UC: "Uncommons",
  R: "Rares",
  SR: "Super rares",
  SEC: "Secret rares",
  PR: "Promos",
};

/** Takes sets, or some rarities of a set, off Missing Playables: pick, then confirm. */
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

const BLOCKS = [
  { block: "block1", label: "Block 1", sets: BLOCK_1_TEXT },
  { block: "block2", label: "Block 2", sets: BLOCK_2_TEXT },
] as const;

type PickCards = (cards: Card[], on: boolean) => void;

/** One set: press it to pick all of it, or its rarities to pick only those. */
function SetTile({ set, picked, onPick }: { set: SetGroup; picked: Set<string>; onPick: PickCards }) {
  const countIn = (cards: Card[]) => cards.filter((c) => picked.has(c.id)).length;
  const count = countIn(set.cards);
  const all = count === set.cards.length;
  return (
    <li
      className={`rounded-lg bg-raised ring-inset transition-shadow duration-100 ${
        count > 0 ? "ring-2 ring-ribbon" : "ring-1 ring-line"
      }`}
    >
      <button
        type="button"
        aria-pressed={all ? true : count > 0 ? "mixed" : false}
        aria-label={`All of ${set.setCode} ${set.setName}, ${countLabel(set.cards.length)}`}
        onClick={() => onPick(set.cards, !all)}
        className="flex w-full items-center gap-3 rounded-lg p-2.5 text-left hover:bg-hover"
      >
        <span aria-hidden="true" className="flex w-[4.5rem] shrink-0">
          {set.cards.slice(0, FAN_SIZE).map((c, i) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={c.id}
              src={cardImageSrc(c)}
              alt=""
              loading="lazy"
              className={`aspect-[5/7] w-10 shrink-0 rounded-sm bg-slot object-cover ring-1 ring-ink ${
                i > 0 ? "-ml-6" : ""
              }`}
            />
          ))}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-display text-xl font-bold leading-tight">{set.setCode}</span>
          <span className="block truncate text-xs text-muted">{set.setName}</span>
          <span className={`block text-sm font-semibold ${count > 0 ? "text-ribbon" : ""}`}>
            {count > 0 ? `Removing ${count} of ${set.cards.length}` : countLabel(set.cards.length)}
          </span>
        </span>
      </button>
      {set.rarities.length > 1 && (
        <div role="group" aria-label={`Rarities in ${set.setCode}`} className="flex flex-wrap gap-1.5 px-2.5 pb-2.5">
          {set.rarities.map(({ rarity, cards }) => {
            const on = countIn(cards) === cards.length;
            return (
              <button
                key={rarity}
                type="button"
                aria-pressed={on}
                aria-label={`${RARITY_NAMES[rarity] ?? rarity} in ${set.setCode}, ${countLabel(cards.length)}`}
                title={RARITY_NAMES[rarity]}
                onClick={() => onPick(cards, !on)}
                className={`press min-h-8 rounded-md px-2.5 text-xs font-semibold touch:min-h-11 ${
                  on ? "bg-ribbon-deep text-white" : "bg-surface text-muted hover:text-text"
                }`}
              >
                {rarity} {cards.length}
              </button>
            );
          })}
        </div>
      )}
    </li>
  );
}

function RemoveSetsDialog({ cards, onClose }: { cards: Card[]; onClose: () => void }) {
  const { actions } = useCollection();
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [confirming, setConfirming] = useState(false);
  const [search, setSearch] = useState("");
  const [rarity, setRarity] = useState("");
  const allSets = useMemo(() => groupCardsBySets(cards), [cards]);
  // Only what matches the filters can be picked.
  const sets = useMemo(() => {
    const words = search.toLowerCase().split(/\s+/).filter(Boolean);
    const matching = allSets.flatMap((s) =>
      s.rarities
        .filter((r) => !rarity || r.rarity === rarity)
        .flatMap((r) => r.cards)
        .filter((c) => {
          const text = `${s.setCode} ${s.setName} ${c.cardNumber} ${c.name ?? ""}`.toLowerCase();
          return words.every((w) => text.includes(w));
        })
    );
    return groupCardsBySets(matching);
  }, [allSets, search, rarity]);
  const shown = sets.flatMap((s) => s.cards);
  const inAnySet = new Set(allSets.flatMap((s) => s.rarities.map((r) => r.rarity)));
  const rarities = [...CARD_RARITIES, "Other"].filter((r) => inAnySet.has(r) || r === rarity);

  const toRemove = cards.filter((c) => picked.has(c.id));
  const count = countLabel(toRemove.length);
  const pickedSets = allSets.filter((s) => s.cards.some((c) => picked.has(c.id)));
  const hidden = toRemove.length - shown.filter((c) => picked.has(c.id)).length;

  function change(next: Set<string>) {
    setPicked(next);
    setConfirming(false);
  }

  const pick: PickCards = (changed, on) => {
    const next = new Set(picked);
    for (const c of changed) {
      if (on) next.add(c.id);
      else next.delete(c.id);
    }
    change(next);
  };

  return (
    <Modal
      title="Remove sets"
      description="Click a set to take all of it off Missing Playables, or only some of its rarities. Filters limit what gets picked."
      width="sm:max-w-3xl"
      onClose={onClose}
      footer={(close) => (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <p role="status" className="min-w-0 text-sm">
            {toRemove.length === 0 ? (
              <span className="text-muted">Nothing picked yet</span>
            ) : confirming ? (
              <>
                <span className="font-semibold">Remove {count}?</span>{" "}
                <span className="text-muted">Wishlist and Completed stay as they are.</span>
              </>
            ) : (
              <>
                <span className="font-semibold">{count}</span>{" "}
                <span className="text-muted">from {pickedSets.map((s) => s.setCode).join(", ")}</span>
              </>
            )}
            {hidden > 0 && (
              <span className="block font-semibold text-ribbon">Includes {hidden} hidden by the filters.</span>
            )}
          </p>
          <div className="ml-auto flex gap-2">
            <button type="button" onClick={confirming ? () => setConfirming(false) : close} className="btn btn-bare">
              {confirming ? "Back" : "Cancel"}
            </button>
            {confirming ? (
              // A new key, so a double click on Remove can't also confirm it.
              <button
                key="confirm"
                type="button"
                onClick={(e) => {
                  if (e.detail > 1) return;
                  onClose();
                  void actions.removeMany(toRemove);
                }}
                className="btn btn-danger"
              >
                Yes, remove
              </button>
            ) : (
              <button
                key="remove"
                type="button"
                onClick={() => setConfirming(true)}
                disabled={toRemove.length === 0}
                className="btn btn-danger"
              >
                Remove
              </button>
            )}
          </div>
        </div>
      )}
    >
      <div className="sticky top-0 z-20 space-y-2 bg-surface pb-3 pt-1">
        <div className="flex flex-wrap gap-2">
          <div className="relative min-w-48 flex-1">
            <Icon
              name="search"
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Set or card"
              aria-label="Filter by set or card"
              className="field pl-9!"
            />
          </div>
          <Select
            label="Rarity"
            value={rarity}
            options={[
              { value: "", label: "All rarities" },
              ...rarities.map((r) => ({ value: r, label: RARITY_NAMES[r] ?? r })),
            ]}
            onChange={setRarity}
            active={!!rarity}
            className="w-40! shrink-0"
          />
        </div>
        <div role="group" aria-label="Pick a whole block" className="flex flex-wrap items-center gap-2">
          {BLOCKS.map(({ block, label, sets: included }) => {
            const inBlock = shown.filter((c) => blockForSetCode(setPrefixFromCardNumber(c.cardNumber!)) === block);
            const on = inBlock.length > 0 && inBlock.every((c) => picked.has(c.id));
            return (
              <button
                key={block}
                type="button"
                aria-pressed={on}
                disabled={inBlock.length === 0}
                title={included}
                onClick={() => pick(inBlock, !on)}
                className={`btn ${on ? "btn-danger" : "btn-quiet"}`}
              >
                {label} ({inBlock.length})
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => (picked.size > 0 ? change(new Set()) : pick(shown, true))}
            disabled={picked.size === 0 && shown.length === 0}
            className="btn btn-bare ml-auto px-2!"
          >
            {picked.size > 0 ? "Clear picks" : "Select all"}
          </button>
        </div>
      </div>
      {sets.length === 0 && (
        <p className="py-8 text-center text-sm text-muted">
          {allSets.length === 0
            ? "These cards have no card number, so they can't be grouped by set. Remove them from the list instead."
            : "No cards match. Clear the search, or pick another rarity."}
        </p>
      )}
      <ul className="grid gap-2.5 sm:grid-cols-2">
        {sets.map((s) => (
          <SetTile key={s.setCode} set={s} picked={picked} onPick={pick} />
        ))}
      </ul>
    </Modal>
  );
}
