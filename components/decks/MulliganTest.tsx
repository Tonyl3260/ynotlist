"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { lifeOf, loadCardPlay, type CardPlay } from "@/lib/card-play";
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
import * as solo from "@/lib/solo";
import { HAND_SIZE, type GameState, type Result, type TurnOrder } from "@/lib/solo";
import { useToast } from "@/lib/toast-context";
import type { CatalogCard } from "@/lib/types";
import { EmptyState } from "../CardGrid";
import { Icon } from "../ui/icons";
import { Modal } from "../ui/Modal";
import { PillTabs } from "../ui/PillTabs";
import { Select } from "../ui/Select";
import { LookPanel, TriggerPanel } from "./EffectPanels";
import { SoloBoard } from "./SoloBoard";

/** How many turns ahead the draw odds look. */
const LOOKAHEAD = [1, 2, 3];
/** Used when the card data has no Life for a leader, or couldn't load. */
const DEFAULT_LIFE = 5;
const NO_PLAY_DATA: CardPlay = { types: {}, life: {}, subtypes: {}, triggerMain: [] };

const costOf = (card: CatalogCard | null) => Math.min(10, Number(card?.cost) || 0);
const percent = (chance: number) => `${chance >= 0.995 && chance < 1 ? ">99" : Math.round(chance * 100)}%`;

interface Session {
  /** Which deck the game is with: one from another deck is gone once you switch. */
  deckId: string;
  /** Changes with every new game, so the opening hand deals in again. */
  game: number;
  /** Every state so far, the current one last. Undo goes back one. */
  history: GameState[];
  /** The keep or mulligan has been saved for this game, so undoing it and choosing again doesn't count twice. */
  recorded: boolean;
}

/**
 * A one-player game for testing a deck: shuffle and draw 5, keep or mulligan once, deal Life, then play out
 * turns with DON!!. The odds and the deck list sit beside it. At /decks?view=mulligan&deck=<deck ID>.
 */
export function MulliganTest({ decks }: { decks: Deck[] }) {
  const router = useRouter();
  const { uid } = useCollection();
  const { showToast } = useToast();
  const sorted = sortDecks(decks, "custom");
  const deckId = useSearchParams().get("deck");
  const deck = sorted.find((d) => d.id === deckId) ?? sorted[0];
  const [session, setSession] = useState<Session | null>(null);
  const [order, setOrder] = useState<TurnOrder>("first");
  const [revealLife, setRevealLife] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [enlarged, setEnlarged] = useState<CatalogCard | null>(null);
  const [play, setPlay] = useState<CardPlay | null>(null);
  const [playFailed, setPlayFailed] = useState(false);

  useEffect(() => {
    let live = true;
    loadCardPlay().then(
      (data) => live && setPlay(data),
      () => {
        if (!live) return;
        setPlay(NO_PLAY_DATA);
        setPlayFailed(true);
      }
    );
    return () => {
      live = false;
    };
  }, []);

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
        Make a deck first, then come back to shuffle it and play out your first turns.
      </EmptyState>
    );
  }

  const current = session?.deckId === deck.id ? session : null;
  const game = current?.history.at(-1) ?? null;
  const count = deckCount(deck);
  const canDraw = count >= HAND_SIZE && play !== null;
  const life = (play && lifeOf(play, deck.leader)) ?? DEFAULT_LIFE;

  const start = (turnOrder = order) => {
    setProblem(null);
    setSession({
      deckId: deck.id,
      game: (session?.game ?? 0) + 1,
      history: [solo.newGame(deck.cards, deck.leader, turnOrder, life)],
      recorded: false,
    });
  };
  /** Applies an action, or says why it can't be done. */
  const apply = (result: Result) => {
    if (!current) return;
    if (typeof result === "string") {
      setProblem(result);
      return;
    }
    setProblem(null);
    setSession({ ...current, history: [...current.history, result] });
  };
  const choose = (choice: "keep" | "mulligan") => {
    if (!current || !game) return;
    const result = choice === "keep" ? solo.keep(game) : solo.mulligan(game);
    if (typeof result === "string") {
      setProblem(result);
      return;
    }
    setProblem(null);
    setSession({ ...current, history: [...current.history, result], recorded: true });
    if (!current.recorded) {
      recordOpeningHand(uid, deck.id, choice).catch(() =>
        showToast({ message: "Your choice didn't save. Check your connection and try again." })
      );
    }
  };
  const undo = () => {
    if (!current || current.history.length < 2) return;
    setProblem(null);
    setSession({ ...current, history: current.history.slice(0, -1) });
  };
  const changeOrder = (next: TurnOrder) => {
    setOrder(next);
    // Turn order only matters from the start, so an opening hand is dealt again. A game under way carries on.
    if (game && game.turn === 0) start(next);
  };

  const choices = deck.keeps + deck.mulligans;
  const inGame = game !== null && game.turn > 0;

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
                <img
                  src={deckCard(d.leader)?.imageUrl}
                  alt=""
                  className="aspect-[5/7] w-5 shrink-0 rounded-[2px] bg-raised object-cover"
                />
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
        <button type="button" className="btn btn-primary max-sm:flex-1" disabled={!canDraw} onClick={() => start()}>
          <Icon name={game ? "refresh" : "deck"} className="h-4 w-4" />
          {game ? "Reset game" : "Draw 5"}
        </button>
      </div>

      <p className="mt-2 text-sm text-muted">
        {count < HAND_SIZE ? (
          <>
            This deck has {count} cards. Add at least {HAND_SIZE} to draw a hand.
          </>
        ) : (
          <>
            {count === DECK_SIZE ? `Shuffles all ${DECK_SIZE} cards` : `Shuffles this deck's ${count} of ${DECK_SIZE} cards`}{" "}
            and draws {HAND_SIZE}. Keep or mulligan once, then {life} Life {life === 1 ? "card is" : "cards are"} dealt
            face down
            {playFailed ? " (the card data didn't load, so every leader gets 5)" : ` for ${solo.cardName(deck.leader)}`}.
            {inGame && game.order !== order && " The new turn order starts with the next game."}
          </>
        )}
      </p>

      <div className="mt-4 grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <section aria-label="Game" className="min-w-0">
          {!game || !current ? (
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
          ) : game.turn === 0 ? (
            <>
              <OpeningHand
                key={current.game}
                deck={deck}
                game={game}
                onEnlarge={setEnlarged}
                onKeep={() => choose("keep")}
                onMulligan={() => choose("mulligan")}
              />
              <Problem text={problem} />
            </>
          ) : (
            <>
              <GameBar
                game={game}
                revealLife={revealLife}
                canUndo={current.history.length > 1}
                onRevealLife={() => setRevealLife((r) => !r)}
                onNextTurn={() => apply(solo.nextTurn(game))}
                onDamage={() => apply(solo.takeDamage(game, play ?? NO_PLAY_DATA))}
                onUndo={undo}
              />
              <Problem text={problem} />
              {game.pending?.kind === "look" && (
                <LookPanel
                  // A new panel for each effect, so its picks start empty.
                  key={current.history.length}
                  deck={deck}
                  look={game.pending}
                  play={play ?? NO_PLAY_DATA}
                  onEnlarge={setEnlarged}
                  onDone={(picks, order) => apply(solo.resolveLook(game, play ?? NO_PLAY_DATA, picks, order))}
                />
              )}
              {game.pending?.kind === "trigger" && (
                <TriggerPanel
                  deck={deck}
                  card={game.pending.card}
                  onEnlarge={setEnlarged}
                  onChoose={(use) => apply(solo.resolveTrigger(game, play ?? NO_PLAY_DATA, use))}
                />
              )}
              <SoloBoard
                deck={deck}
                game={game}
                revealLife={revealLife}
                onPlay={(id) => apply(solo.playCard(game, id, play ?? NO_PLAY_DATA))}
                onAction={(id, action) => apply(solo.actOn(game, id, action))}
              />
              <p className="mt-2 text-xs text-muted">
                <span className="touch:hidden">
                  Click or drag a card from your hand to play it. Click or right-click a card for rest, untap, trash,
                  return to hand and DON!!.
                </span>
                <span className="hidden touch:inline">
                  Tap a card in your hand to play it. Tap a card in play, or long-press any card, for more.
                </span>
              </p>
            </>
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

        <aside aria-label="Game details" className="space-y-3">
          {inGame && <GameLog log={game.log} />}
          <HandStats deck={deck} game={game} order={game?.order ?? order} />
        </aside>
      </div>

      {enlarged && (
        <Modal title={enlarged.name} width="sm:max-w-md" onClose={() => setEnlarged(null)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={enlarged.imageUrl}
            alt={enlarged.name}
            className="mx-auto aspect-[5/7] w-full max-w-sm rounded-xl bg-raised object-cover"
          />
        </Modal>
      )}
    </div>
  );
}

/** Why the last action couldn't be done. Read out by screen readers. */
function Problem({ text }: { text: string | null }) {
  return (
    <p
      role="status"
      aria-live="polite"
      className={text ? "my-2 rounded-md bg-loss/10 px-3 py-2 text-sm text-loss" : "sr-only"}
    >
      {text}
    </p>
  );
}

/** The five cards to keep or mulligan, in one row. */
function OpeningHand({
  deck,
  game,
  onEnlarge,
  onKeep,
  onMulligan,
}: {
  deck: Deck;
  game: GameState;
  onEnlarge: (card: CatalogCard) => void;
  onKeep: () => void;
  onMulligan: () => void;
}) {
  return (
    <>
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <h2 className="text-lg font-bold">Opening hand</h2>
        <span className="text-sm text-muted">{game.deck.length} left in deck</span>
      </div>
      <ul className="flex gap-1.5 sm:gap-2">
        {game.hand.map((card, i) => {
          const version = deckVersion(deck, card.number);
          return (
            <li key={card.id} className="drawn min-w-0 max-w-32 flex-1" style={{ "--i": i } as React.CSSProperties}>
              <button
                type="button"
                onClick={() => version && onEnlarge(version)}
                aria-label={`${version?.name ?? card.number}, card ${i + 1} of ${game.hand.length}. Enlarge`}
                className="block w-full rounded-md transition-transform duration-(--duration-press) hover:-translate-y-1"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={version?.imageUrl}
                  alt=""
                  className="aspect-[5/7] w-full rounded-md bg-raised object-cover shadow-card"
                />
              </button>
              <p className="mt-1 truncate text-[0.625rem] text-muted sm:text-xs">{card.number}</p>
            </li>
          );
        })}
      </ul>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={onKeep} className="btn btn-add max-sm:flex-1">
          <Icon name="check" className="h-4 w-4" />
          Keep
        </button>
        <button
          type="button"
          onClick={onMulligan}
          title="Shuffle the hand back and draw 5 new cards. Once per game, and the new hand is kept."
          className="btn btn-quiet max-sm:flex-1"
        >
          Mulligan
        </button>
      </div>
    </>
  );
}

/** The turn, and the buttons that move the game on. */
function GameBar({
  game,
  revealLife,
  canUndo,
  onRevealLife,
  onNextTurn,
  onDamage,
  onUndo,
}: {
  game: GameState;
  revealLife: boolean;
  canUndo: boolean;
  onRevealLife: () => void;
  onNextTurn: () => void;
  onDamage: () => void;
  onUndo: () => void;
}) {
  return (
    <div className="mb-2 flex flex-wrap items-center gap-2">
      <p className="mr-1 flex items-baseline gap-1.5" aria-live="polite">
        <span className="text-lg font-black">Turn {game.turn}</span>
        <span className="text-xs text-muted">going {game.order === "first" ? "1st" : "2nd"}</span>
      </p>
      <button type="button" onClick={onNextTurn} className="btn btn-primary max-sm:flex-1">
        Next turn
      </button>
      <button
        type="button"
        onClick={onDamage}
        disabled={game.life.length === 0}
        title="Move the top Life card to your hand"
        className="btn btn-quiet max-sm:flex-1"
      >
        Take damage
        <span className="text-xs text-muted">{game.life.length} Life</span>
      </button>
      <div className="flex gap-2 sm:ml-auto">
        <button
          type="button"
          aria-pressed={revealLife}
          onClick={onRevealLife}
          title={revealLife ? "Turn your Life cards face down" : "Show your Life cards face up"}
          className={`btn btn-quiet ${revealLife ? "text-link" : ""}`}
        >
          <Icon name={revealLife ? "eyeOff" : "eye"} className="h-4 w-4" />
          {revealLife ? "Hide Life" : "Reveal Life"}
        </button>
        <button type="button" onClick={onUndo} disabled={!canUndo} title="Undo the last action" className="btn btn-quiet">
          <Icon name="undo" className="h-4 w-4" />
          Undo
        </button>
      </div>
    </div>
  );
}

/** What happened, the newest first. */
function GameLog({ log }: { log: string[] }) {
  return (
    <section className="rounded-lg border border-line bg-surface p-3">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">Game log</h3>
      <ol className="mt-1.5 max-h-56 space-y-1 overflow-y-auto text-sm max-lg:max-h-40">
        {log
          .map((line, i) => ({ line, i }))
          .reverse()
          .map(({ line, i }) => (
            <li key={i} className={`flex gap-2 ${i === log.length - 1 ? "" : "text-muted"}`}>
              <span aria-hidden="true" className="w-5 shrink-0 text-right text-[11px] leading-5 text-muted">
                {i + 1}
              </span>
              <span className={line.startsWith("Turn ") ? "font-semibold" : ""}>{line}</span>
            </li>
          ))}
      </ol>
    </section>
  );
}

/**
 * The hand's costs and counter, the odds of drawing a cost, and the deck list with the hand's cards marked.
 * Before a game the odds are for a fresh shuffle; during one they're from the cards actually left in the deck.
 */
function HandStats({ deck, game, order }: { deck: Deck; game: GameState | null; order: TurnOrder }) {
  const rows = useMemo(() => deckRows(deck, new Map()), [deck]);
  const [pickedCost, setCost] = useState<number | null>(null);
  const deckSize = rows.reduce((sum, r) => sum + r.count, 0);
  const hand = game?.hand.map((c) => c.number) ?? [];
  const inHand = new Map<string, number>();
  for (const number of hand) inHand.set(number, (inHand.get(number) ?? 0) + 1);
  const left = new Map<string, number>();
  for (const number of game?.deck ?? []) left.set(number, (left.get(number) ?? 0) + 1);
  const handCards = hand.map(deckCard);
  const counter = handCards.reduce((sum, c) => sum + (c?.counter ?? 0), 0);

  const byCost = Array.from({ length: 11 }, () => 0);
  for (const c of handCards) byCost[costOf(c)]++;
  const copiesByCost = Array.from({ length: 11 }, () => 0);
  for (const r of rows) copiesByCost[costOf(r.card)] += r.count;
  // What's left to draw from: the deck itself once a hand is out.
  const leftByCost = Array.from({ length: 11 }, () => 0);
  for (const [number, n] of left) leftByCost[costOf(deckCard(number))] += n;
  const pool = game ? leftByCost : copiesByCost;
  const poolSize = game ? game.deck.length : deckSize;

  const costs = copiesByCost.flatMap((n, cost) => (n > 0 ? [cost] : []));
  // Starts on the most common cost.
  const cost =
    pickedCost !== null && costs.includes(pickedCost)
      ? pickedCost
      : costs.reduce((a, b) => (copiesByCost[b] > copiesByCost[a] ? b : a), costs[0] ?? 0);

  // Each column: its label, and how many cards come off the deck by then.
  const second = order === "second";
  const columns: { label: string; draws: number }[] = !game
    ? // A fresh shuffle: the opening 5, a draw each turn after the first, and one more going 2nd.
      LOOKAHEAD.map((t) => ({ label: `By turn ${t}`, draws: HAND_SIZE + (t - 1) + (second ? 1 : 0) }))
    : game.turn === 0
      ? // The hand is out. Life comes off the top next, but face down, so it doesn't change the odds.
        LOOKAHEAD.map((t) => ({ label: `By turn ${t}`, draws: t - 1 + (second ? 1 : 0) }))
      : LOOKAHEAD.map((k) => ({ label: `By turn ${game.turn + k}`, draws: k }));
  const held = byCost[cost];

  return (
    <>
      <section className="rounded-lg border border-line bg-surface p-3">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">This hand</h3>
        {hand.length === 0 ? (
          <p className="mt-1 text-sm text-muted">
            {game ? "Your hand is empty." : "Draw a hand to see its costs and counters."}
          </p>
        ) : (
          <>
            <p className="mt-1 text-sm">
              <span className="text-2xl font-black">+{counter.toLocaleString("en-US")}</span>{" "}
              <span className="text-muted">
                counter in {hand.length} {hand.length === 1 ? "card" : "cards"}
              </span>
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
            At least one cost <span className="font-bold">{cost}</span> card
            {game ? (
              <>
                {" "}
                drawn, with {pool[cost]} of {poolSize} left in the deck
                {held > 0 && <span className="text-muted"> ({held} already in hand)</span>}:
              </>
            ) : (
              <>
                {" "}
                ({copiesByCost[cost]} in the deck), going {second ? "2nd" : "1st"}:
              </>
            )}
          </p>
          <div role="group" aria-label="Cost" className="mt-2 flex flex-wrap gap-1 touch:gap-2">
            {costs.map((c) => (
              <button
                key={c}
                type="button"
                aria-pressed={c === cost}
                onClick={() => setCost(c)}
                className={`press h-7 min-w-7 rounded-full px-2 text-xs font-bold touch:h-11 touch:min-w-11 ${
                  c === cost ? "bg-text text-ink" : "bg-raised text-muted hover:text-text"
                }`}
              >
                {c}
                {c === 10 && "+"}
              </button>
            ))}
          </div>
          <dl className="mt-3 grid grid-cols-3 gap-px overflow-hidden rounded-md border border-line bg-line text-center">
            {columns.map(({ label, draws }) => (
              <div key={label} className="bg-surface px-1 py-2">
                <dt className="text-[11px] text-muted">{label}</dt>
                <dd className="text-lg font-black">{percent(chanceOfAtLeastOne(poolSize, pool[cost], draws))}</dd>
                <dd className="text-[10px] text-muted">
                  {draws} {game ? (draws === 1 ? "draw" : "draws") : "cards seen"}
                </dd>
              </div>
            ))}
          </dl>
          <p className="mt-2 text-[11px] text-muted">
            {game
              ? `Exact odds from the ${poolSize} cards left in the deck${game.turn > 0 ? ", one draw a turn" : ""}.`
              : `Exact odds from this deck's ${deckSize} cards, without a mulligan.`}
          </p>
        </section>
      )}

      <section className="rounded-lg border border-line bg-surface p-3">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">
          Deck · {game ? `${game.deck.length} of ${deckSize} left` : `${deckSize} cards`}
        </h3>
        <ul className="mt-1.5 max-h-[28rem] divide-y divide-line overflow-y-auto text-sm max-lg:max-h-none">
          {rows.map((r) => {
            const n = inHand.get(r.card.cardNumber) ?? 0;
            const remaining = game ? (left.get(r.card.cardNumber) ?? 0) : r.count;
            return (
              <li
                key={r.card.cardNumber}
                className={`relative flex items-center gap-2 py-1 pl-2 pr-1 ${n > 0 ? "bg-raised" : ""}`}
              >
                {n > 0 && <span aria-hidden="true" className="absolute inset-y-0 left-0 w-[3px] bg-accent" />}
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-raised text-[11px] font-bold ring-1 ring-line">
                  {costOf(r.card)}
                </span>
                <span
                  className={`min-w-0 flex-1 truncate ${n > 0 ? "font-semibold" : ""} ${
                    remaining === 0 && n === 0 ? "text-muted" : ""
                  }`}
                >
                  {r.version.name}
                </span>
                {n > 0 && <span className="shrink-0 text-xs font-bold text-link">{n} in hand</span>}
                <span
                  className="w-9 shrink-0 text-right text-xs text-muted"
                  title={game ? `${remaining} of ${r.count} left in the deck` : undefined}
                >
                  {game ? `${remaining}/${r.count}` : `×${r.count}`}
                </span>
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}
