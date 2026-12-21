"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import type { CatalogCard } from "@/lib/types";
import { DECK_SIZE, deckCard, deckCount, deckVersion, sortDecks, type Deck } from "@/lib/decks";
import { EmptyState } from "../CardGrid";
import { CardDetailPopout } from "../CardDetailPopout";
import { Icon } from "../ui/icons";
import { Select } from "../ui/Select";

const HAND_SIZE = 5;

/** Every copy in the deck, in a random order (Fisher–Yates, with crypto randomness). */
function shuffledDeck(deck: Deck): string[] {
  const cards = Object.entries(deck.cards).flatMap(([number, copies]) => Array<string>(copies).fill(number));
  const random = new Uint32Array(cards.length);
  crypto.getRandomValues(random);
  for (let i = cards.length - 1; i > 0; i--) {
    const j = random[i] % (i + 1);
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}

interface Hand {
  /** Changes with every deal, so the cards animate in again. */
  deal: number;
  cards: string[];
  /** The rest of the deck, top first. */
  library: string[];
  mulliganed: boolean;
}

function deal(deck: Deck, previous: Hand | null, mulliganed: boolean): Hand {
  const library = shuffledDeck(deck);
  return { deal: (previous?.deal ?? 0) + 1, cards: library.slice(0, HAND_SIZE), library: library.slice(HAND_SIZE), mulliganed };
}

/** Shuffle a deck and draw an opening hand, with the one mulligan the rules allow. At /decks?view=mulligan&deck=<deck ID>. */
export function MulliganTest({ decks }: { decks: Deck[] }) {
  const router = useRouter();
  const sorted = sortDecks(decks, "custom");
  const deckId = useSearchParams().get("deck");
  const deck = sorted.find((d) => d.id === deckId) ?? sorted[0];
  const [hand, setHand] = useState<Hand | null>(null);
  const [handDeck, setHandDeck] = useState<string | null>(null);
  const [opened, setOpened] = useState<CatalogCard | null>(null);

  if (!deck) {
    return (
      <EmptyState
        title="No decks to test"
        action={
          <Link href="/decks" className="btn btn-primary">
            Go to My decks
          </Link>
        }
      >
        Make a deck first, then come back to shuffle it and draw an opening hand.
      </EmptyState>
    );
  }

  // A hand from another deck is gone once you switch.
  const shown = handDeck === deck.id ? hand : null;
  const count = deckCount(deck);
  const leader = deckCard(deck.leader);
  const canDraw = count >= HAND_SIZE;
  const draw = (mulligan: boolean) => {
    setHand(deal(deck, shown, mulligan));
    setHandDeck(deck.id);
  };

  return (
    <div className="mx-auto w-full max-w-4xl">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1 basis-64">
          <span className="mb-1 block text-xs text-muted">Deck</span>
          <Select
            label="Deck"
            value={deck.id}
            options={sorted.map((d) => ({
              value: d.id,
              label: d.name || deckCard(d.leader)?.name || "Untitled deck",
              mark: (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={deckCard(d.leader)?.imageUrl} alt="" className="aspect-[5/7] w-5 shrink-0 rounded-[2px] bg-raised object-cover" />
              ),
            }))}
            onChange={(id) => router.replace(`/decks?view=mulligan&deck=${encodeURIComponent(id)}`)}
            className="w-full"
          />
        </div>
        <div className="flex gap-2 max-sm:w-full">
          <button
            type="button"
            className="btn btn-primary max-sm:flex-1"
            disabled={!canDraw}
            onClick={() => draw(false)}
          >
            <Icon name="deck" className="h-4 w-4" />
            {shown ? "New hand" : "Draw 5"}
          </button>
          {shown && (
            <button
              type="button"
              className="btn btn-quiet max-sm:flex-1"
              disabled={shown.mulliganed}
              onClick={() => draw(true)}
              title="Put the hand back, shuffle and draw 5 again. Once per game."
            >
              {shown.mulliganed ? "Mulliganed" : "Mulligan"}
            </button>
          )}
        </div>
      </div>

      <p className="mt-3 text-sm text-muted">
        {count === DECK_SIZE ? (
          <>Shuffles all {DECK_SIZE} cards, then draws {HAND_SIZE}. You can mulligan once: the hand goes back, the deck is shuffled and you draw {HAND_SIZE} new cards.</>
        ) : canDraw ? (
          <>This deck has {count} of {DECK_SIZE} cards, so the odds won&apos;t match a finished deck.</>
        ) : (
          <>This deck has {count} cards. Add at least {HAND_SIZE} to draw a hand.</>
        )}
      </p>

      {shown ? (
        <>
          <div className="mb-2 mt-5 flex items-baseline justify-between gap-3">
            <h2 className="text-lg font-bold">{shown.mulliganed ? "Hand after mulligan" : "Opening hand"}</h2>
            <span className="text-sm text-muted">{shown.library.length} left in deck</span>
          </div>
          <ul key={shown.deal} className="grid grid-cols-5 gap-1.5 sm:gap-3">
            {shown.cards.map((number, i) => {
              const card = deckVersion(deck, number);
              return (
                <li key={i} className="drawn" style={{ animationDelay: `${i * 70}ms` }}>
                  <button
                    type="button"
                    onClick={() => card && setOpened(card)}
                    aria-label={`${card?.name ?? number}, card ${i + 1} of ${HAND_SIZE}`}
                    className="block w-full rounded-lg transition-transform duration-150 hover:-translate-y-1"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={card?.imageUrl}
                      alt=""
                      className="aspect-[5/7] w-full rounded-md bg-raised object-cover shadow-lg sm:rounded-lg"
                    />
                  </button>
                  <p className="mt-1 truncate text-[0.625rem] text-muted sm:text-xs">{number}</p>
                </li>
              );
            })}
          </ul>
        </>
      ) : (
        canDraw && (
          <div className="mt-5 flex flex-col items-center gap-3 rounded-xl border border-dashed border-line py-10 text-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={leader?.imageUrl} alt="" className="aspect-[5/7] w-24 rounded-lg bg-raised object-cover" />
            <p className="text-sm text-muted">Press Draw 5 to shuffle and draw your opening hand.</p>
          </div>
        )
      )}

      {opened && <CardDetailPopout printing={opened} onClose={() => setOpened(null)} />}
    </div>
  );
}
