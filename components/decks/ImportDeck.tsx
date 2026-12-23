"use client";

import { useId, useMemo, useState } from "react";
import { DECK_SIZE, parseDeckList } from "@/lib/decks";
import type { CatalogCard } from "@/lib/types";
import { Modal } from "../ui/Modal";

const PLACEHOLDER = "1xOP17-099\n4xOP18-100\n4xOP18-099";

/** Reads a pasted deck list, like the one "Copy deck list" makes. */
export function ImportDeck({
  currentLeader,
  onImport,
  onClose,
}: {
  /** Set when importing into a deck: its cards are replaced, and its leader is kept if the list has none. */
  currentLeader?: CatalogCard | null;
  onImport: (leader: CatalogCard, cards: Record<string, number>) => void;
  onClose: () => void;
}) {
  const [text, setText] = useState("");
  const summaryId = useId();
  const list = useMemo(() => parseDeckList(text), [text]);
  const leader = list.leaders[0] ?? currentLeader ?? null;
  const total = Object.values(list.cards).reduce((sum, n) => sum + n, 0);
  const isEmpty = text.trim() === "";
  // Needs at least one card, so a half-pasted list can't empty a deck.
  const canImport = leader !== null && list.leaders.length <= 1 && total > 0;

  const notes: string[] = [];
  if (isEmpty) notes.push("Paste a list to import it.");
  else {
    if (list.leaders.length > 1) {
      notes.push(`A deck has one leader, but this has ${list.leaders.map((c) => c.cardNumber).join(" and ")}.`);
    } else if (!leader) notes.push("The list needs a leader, like 1xOP17-099.");
    else if (total === 0) notes.push("The list needs at least one card besides the leader.");
    if (list.unknown.length > 0) notes.push(`Not in the card data, so left out: ${list.unknown.join(", ")}.`);
    if (list.unreadable.length > 0) notes.push(`Couldn't read: ${list.unreadable.join(", ")}.`);
    if (list.reduced.length > 0) notes.push(`Over the limit, so lowered: ${list.reduced.join(", ")}.`);
  }

  return (
    <Modal
      title="Import deck"
      description={
        currentLeader === undefined
          ? "Paste a deck list with one card per line."
          : "Paste a deck list with one card per line. It replaces the cards in this deck."
      }
      onClose={onClose}
      footer={(close) => (
        <div className="flex justify-end gap-2">
          <button type="button" onClick={close} className="btn btn-bare">
            Cancel
          </button>
          <button
            type="button"
            onClick={() => leader && onImport(leader, list.cards)}
            disabled={!canImport}
            className="btn btn-primary"
          >
            Import
          </button>
        </div>
      )}
    >
      <textarea
        autoFocus
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={12}
        spellCheck={false}
        placeholder={PLACEHOLDER}
        aria-label="Deck list"
        aria-describedby={summaryId}
        className="field block resize-y"
      />
      <div id={summaryId} role="status" className="mt-2 space-y-1 text-sm">
        {!isEmpty && leader && list.leaders.length <= 1 && (
          <p className="font-semibold">
            {leader.name} · {total}/{DECK_SIZE} cards
          </p>
        )}
        {notes.map((n) => (
          <p key={n} className={isEmpty ? "text-muted" : "text-loss"}>
            {n}
          </p>
        ))}
      </div>
    </Modal>
  );
}
