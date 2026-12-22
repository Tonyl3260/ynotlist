"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { useCollection } from "@/lib/collection-context";
import {
  chanceOfAtLeastOne,
  DECK_SIZE,
  deckCard,
  deckCount,
  deckRows,
  deckVersion,
  recordOpeningHand,
  sortDecks,
  type Deck,
} from "@/lib/decks";
import { useToast } from "@/lib/toast-context";
import type { CatalogCard } from "@/lib/types";
import { EmptyState } from "../CardGrid";
import { Icon } from "../ui/icons";
import { Modal } from "../ui/Modal";
import { PillTabs } from "../ui/PillTabs";
import { Select } from "../ui/Select";

const HAND_SIZE = 5;
/** Turns the draw odds cover. */
const TURNS = [1, 2, 3];

type TurnOrder = "first" | "second";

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

interface Game {
  /** Changes with every deal, so the cards animate in again. */
  deal: number;
  /** Card numbers in the hand. The first five are the opening hand; any after them were drawn. */
  hand: string[];
  /** The rest of the deck, top first. */
  library: string[];
  /** Kept or mulliganed: the one choice each game allows has been made. */
  decided: boolean;
  mulliganed: boolean;
}

function newGame(deck: Deck, previous: Game | null, mulliganed = false): Game {
  const library = shuffledDeck(deck);
  return {
    deal: (previous?.deal ?? 0) + 1,
    hand: library.slice(0, HAND_SIZE),
    library: library.slice(HAND_SIZE),
    decided: mulliganed,
    mulliganed,
  };
}

/** Moves the top card of the deck into the hand. */
const drawOne = (game: Game): Game =>
  game.library.length === 0
    ? game
    : { ...game, hand: [...game.hand, game.library[0]], library: game.library.slice(1) };

const costOf = (card: CatalogCard | null) => Math.min(10, Number(card?.cost) || 0);
const percent = (chance: number) => `${chance >= 0.995 && chance < 1 ? ">99" : Math.round(chance * 100)}%`;

/**
 * Shuffle a deck and draw an opening hand, keep it or mulligan once, then draw on.
 * The hand is on the left and its numbers on the right. At /decks?view=mulligan&deck=<deck ID>.
 */
export function MulliganTest({ decks }: { decks: Deck[] }) {
  const router = useRouter();
  const { uid } = useCollection();
  const { showToast } = useToast();
  const sorted = sortDecks(decks, "custom");
  const deckId = useSearchParams().get("deck");
  const deck = sorted.find((d) => d.id === deckId) ?? sorted[0];
  const [game, setGame] = useState<Game | null>(null);
  const [gameDeck, setGameDeck] = useState<string | null>(null);
  const [order, setOrder] = useState<TurnOrder>("first");
  const [enlarged, setEnlarged] = useState<CatalogCard | null>(null);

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
  const shown = gameDeck === deck.id ? game : null;
  const count = deckCount(deck);
  const canDraw = count >= HAND_SIZE;
  const start = () => {
    setGame(newGame(deck, shown));
    setGameDeck(deck.id);
  };
  // Going second, the first turn's draw comes once the hand is kept.
  const afterChoice = (next: Game) => (order === "second" ? drawOne(next) : next);
  const record = (choice: "keep" | "mulligan") =>
    recordOpeningHand(uid, deck.id, choice).catch(() =>
      showToast({ message: "Your choice didn't save. Check your connection and try again." })
    );
  const keep = () => {
    if (!shown) return;
    setGame(afterChoice({ ...shown, decided: true }));
    record("keep");
  };
  const mulligan = () => {
    setGame(afterChoice(newGame(deck, shown, true)));
    record("mulligan");
  };
  const changeOrder = (next: TurnOrder) => {
    setOrder(next);
    // The extra card only makes sense from the start of a game.
    if (shown) {
      setGame(newGame(deck, shown));
      setGameDeck(deck.id);
    }
  };

  const choices = deck.keeps + deck.mulligans;

  return (
    <div>
      <div className="flex flex-wrap items-end gap-2 sm:gap-3">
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
        <PillTabs
          label="Turn order"
          value={order}
          options={[
            { value: "first", label: "Going 1st" },
            { value: "second", label: "Going 2nd" },
          ]}
          onChange={changeOrder}
          className="max-sm:flex-1"
        />
        <button type="button" className="btn btn-primary max-sm:flex-1" disabled={!canDraw} onClick={start}>
          <Icon name="deck" className="h-4 w-4" />
          {shown ? "New hand" : "Draw 5"}
        </button>
      </div>

      <p className="mt-2 text-sm text-muted">
        {count === DECK_SIZE ? (
          <>
            Shuffles all {DECK_SIZE} cards and draws {HAND_SIZE}. Keep it, or mulligan once for {HAND_SIZE} new cards.
            {order === "second" && " Going 2nd, you draw 1 more on your first turn."}
          </>
        ) : canDraw ? (
          <>This deck has {count} of {DECK_SIZE} cards, so the odds won&apos;t match a finished deck.</>
        ) : (
          <>This deck has {count} cards. Add at least {HAND_SIZE} to draw a hand.</>
        )}
      </p>

      <div className="mt-4 grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <section aria-label="Hand" className="min-w-0">
          {shown ? (
            <HandView
              deck={deck}
              game={shown}
              order={order}
              onEnlarge={setEnlarged}
              onKeep={keep}
              onMulligan={mulligan}
              onDraw={() => setGame(drawOne(shown))}
            />
          ) : (
            canDraw && (
              <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-line py-10 text-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={deckVersion(deck, deck.leader)?.imageUrl}
                  alt=""
                  className="aspect-[5/7] w-20 rounded-lg bg-raised object-cover"
                />
                <p className="text-sm text-muted">Press Draw 5 to shuffle and draw your opening hand.</p>
              </div>
            )
          )}
          <p className="mt-3 text-sm">
            {choices === 0 ? (
              <span className="text-muted">Keep or mulligan a few hands to see your keep rate for this deck.</span>
            ) : (
              <>
                <span className="font-bold">Keep rate {Math.round((deck.keeps / choices) * 100)}%</span>{" "}
                <span className="text-muted">
                  · kept {deck.keeps} of {choices} {choices === 1 ? "hand" : "hands"} with this deck
                </span>
              </>
            )}
          </p>
        </section>

        <HandStats deck={deck} hand={shown?.hand ?? []} order={order} />
      </div>

      {enlarged && (
        <Modal title={enlarged.name} width="sm:max-w-md" onClose={() => setEnlarged(null)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={enlarged.imageUrl} alt={enlarged.name} className="mx-auto aspect-[5/7] w-full max-w-sm rounded-xl bg-raised object-cover" />
        </Modal>
      )}
    </div>
  );
}

function HandView({
  deck,
  game,
  order,
  onEnlarge,
  onKeep,
  onMulligan,
  onDraw,
}: {
  deck: Deck;
  game: Game;
  order: TurnOrder;
  onEnlarge: (card: CatalogCard) => void;
  onKeep: () => void;
  onMulligan: () => void;
  onDraw: () => void;
}) {
  const title = !game.decided
    ? "Opening hand"
    : game.hand.length > HAND_SIZE
      ? `Hand · ${game.hand.length} cards`
      : game.mulliganed
        ? "Hand after mulligan"
        : "Kept hand";
  return (
    <>
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <h2 className="text-lg font-bold">{title}</h2>
        <span className="text-sm text-muted">{game.library.length} left in deck</span>
      </div>
      {/* One row however many cards: they shrink to fit. */}
      <ul key={game.deal} className="flex gap-1.5 sm:gap-2">
        {game.hand.map((number, i) => {
          const card = deckVersion(deck, number);
          const isDrawn = i >= HAND_SIZE;
          return (
            <li
              key={i}
              className="drawn min-w-0 max-w-32 flex-1"
              // The opening hand deals in one by one; later draws join on their own.
              style={{ animationDelay: `${isDrawn ? 0 : i * 70}ms` }}
            >
              <button
                type="button"
                onClick={() => card && onEnlarge(card)}
                aria-label={`${card?.name ?? number}, card ${i + 1} of ${game.hand.length}${isDrawn ? ", drawn" : ""}. Enlarge`}
                className="relative block w-full rounded-md transition-transform duration-150 hover:-translate-y-1"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={card?.imageUrl}
                  alt=""
                  className={`aspect-[5/7] w-full rounded-md bg-raised object-cover shadow-lg ${isDrawn ? "ring-2 ring-accent" : ""}`}
                />
              </button>
              <p className="mt-1 truncate text-[0.625rem] text-muted sm:text-xs">
                {isDrawn ? (i === HAND_SIZE && order === "second" ? "Turn 1 draw" : "Drawn") : number}
              </p>
            </li>
          );
        })}
      </ul>

      <div className="mt-3 flex flex-wrap gap-2">
        {!game.decided ? (
          <>
            <button type="button" onClick={onKeep} className="btn btn-add max-sm:flex-1">
              <Icon name="check" className="h-4 w-4" />
              Keep
            </button>
            <button
              type="button"
              onClick={onMulligan}
              title="Shuffle the hand back and draw 5 new cards. Once per game."
              className="btn btn-quiet max-sm:flex-1"
            >
              Mulligan
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={onDraw}
              disabled={game.library.length === 0}
              title="Add the top card of the deck to the hand"
              className="btn btn-quiet max-sm:flex-1"
            >
              <Icon name="plus" className="h-4 w-4" />
              Draw 1
            </button>
            <span className="flex items-center text-sm text-muted">
              {game.mulliganed ? "Mulliganed. The new hand has to be kept." : "Kept."}
            </span>
          </>
        )}
      </div>
    </>
  );
}

/** The deck with the hand's cards marked, the hand's costs and counters, and the odds of drawing a cost. */
function HandStats({ deck, hand, order }: { deck: Deck; hand: string[]; order: TurnOrder }) {
  const rows = useMemo(() => deckRows(deck, new Map()), [deck]);
  const size = rows.reduce((sum, r) => sum + r.count, 0);
  const inHand = new Map<string, number>();
  for (const number of hand) inHand.set(number, (inHand.get(number) ?? 0) + 1);
  const handCards = hand.map(deckCard);
  const counter = handCards.reduce((sum, c) => sum + (c?.counter ?? 0), 0);

  const byCost = Array.from({ length: 11 }, () => 0);
  for (const c of handCards) byCost[costOf(c)]++;
  const copiesByCost = Array.from({ length: 11 }, () => 0);
  for (const r of rows) copiesByCost[costOf(r.card)] += r.count;
  const costs = copiesByCost.flatMap((n, cost) => (n > 0 ? [cost] : []));
  const [pickedCost, setCost] = useState<number | null>(null);
  // Starts on the most common cost.
  const cost =
    pickedCost !== null && costs.includes(pickedCost)
      ? pickedCost
      : costs.reduce((a, b) => (copiesByCost[b] > copiesByCost[a] ? b : a), costs[0] ?? 0);
  // Cards seen by the end of each turn: the opening 5, a draw each turn after the first, and one more going 2nd.
  const seenBy = (turn: number) => HAND_SIZE + (turn - 1) + (order === "second" ? 1 : 0);

  return (
    <aside aria-label="Hand stats" className="space-y-3">
      <section className="rounded-lg border border-line bg-surface p-3">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">This hand</h3>
        {hand.length === 0 ? (
          <p className="mt-1 text-sm text-muted">Draw a hand to see its costs and counters.</p>
        ) : (
          <>
            <p className="mt-1 text-sm">
              <span className="text-2xl font-black">+{counter.toLocaleString("en-US")}</span>{" "}
              <span className="text-muted">counter in hand</span>
            </p>
            <ol className="mt-2 flex gap-1 text-center text-[11px]">
              {byCost.map((n, c) => (
                <li key={c} className="flex-1" title={`Cost ${c}: ${n} in hand`}>
                  <span className="sr-only">
                    Cost {c}: {n} in hand
                  </span>
                  <span
                    aria-hidden="true"
                    className={`block rounded-sm py-0.5 font-bold ${n > 0 ? "bg-accent text-on-accent" : "bg-raised text-muted"}`}
                  >
                    {n}
                  </span>
                  <span aria-hidden="true" className="mt-0.5 block text-muted">
                    {c}
                    {c === 10 && "+"}
                  </span>
                </li>
              ))}
            </ol>
          </>
        )}
      </section>

      {costs.length > 0 && (
        <section className="rounded-lg border border-line bg-surface p-3">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">Draw odds</h3>
          <p className="mt-1 text-sm">
            At least one cost <span className="font-bold">{cost}</span> card ({copiesByCost[cost]} in the deck), going{" "}
            {order === "first" ? "1st" : "2nd"}:
          </p>
          <div role="group" aria-label="Cost" className="mt-2 flex flex-wrap gap-1">
            {costs.map((c) => (
              <button
                key={c}
                type="button"
                aria-pressed={c === cost}
                onClick={() => setCost(c)}
                className={`press h-7 min-w-7 rounded-full px-2 text-xs font-bold touch:h-9 touch:min-w-9 ${
                  c === cost ? "bg-text text-ink" : "bg-raised text-muted hover:text-text"
                }`}
              >
                {c}
                {c === 10 && "+"}
              </button>
            ))}
          </div>
          <dl className="mt-3 grid grid-cols-3 gap-px overflow-hidden rounded-md border border-line bg-line text-center">
            {TURNS.map((turn) => (
              <div key={turn} className="bg-surface px-1 py-2">
                <dt className="text-[11px] text-muted">By turn {turn}</dt>
                <dd className="text-lg font-black">{percent(chanceOfAtLeastOne(size, copiesByCost[cost], seenBy(turn)))}</dd>
                <dd className="text-[10px] text-muted">{seenBy(turn)} cards seen</dd>
              </div>
            ))}
          </dl>
          <p className="mt-2 text-[11px] text-muted">Exact odds from this deck&apos;s {size} cards, without a mulligan.</p>
        </section>
      )}

      <section className="rounded-lg border border-line bg-surface p-3">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">Deck · {size} cards</h3>
        <ul className="mt-1.5 max-h-[28rem] divide-y divide-line overflow-y-auto text-sm max-lg:max-h-none">
          {rows.map((r) => {
            const n = inHand.get(r.card.cardNumber) ?? 0;
            return (
              <li
                key={r.card.cardNumber}
                className={`relative flex items-center gap-2 py-1 pl-2 pr-1 ${n > 0 ? "bg-raised" : ""}`}
              >
                {n > 0 && <span aria-hidden="true" className="absolute inset-y-0 left-0 w-[3px] bg-accent" />}
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-raised text-[11px] font-bold ring-1 ring-line">
                  {costOf(r.card)}
                </span>
                <span className={`min-w-0 flex-1 truncate ${n > 0 ? "font-semibold" : ""}`}>{r.version.name}</span>
                {n > 0 && <span className="shrink-0 text-xs font-bold text-link">{n} in hand</span>}
                <span className="w-6 shrink-0 text-right text-xs text-muted">×{r.count}</span>
              </li>
            );
          })}
        </ul>
      </section>
    </aside>
  );
}
