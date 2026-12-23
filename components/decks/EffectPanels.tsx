"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { describeFilter, TIMING_LABELS, whyNot } from "@/lib/card-effects";
import type { CardPlay } from "@/lib/card-play";
import { deckCard, deckVersion, type Deck } from "@/lib/decks";
import { cardName, shuffle, type GameCard, type Pending } from "@/lib/solo";
import type { CatalogCard } from "@/lib/types";
import { Icon } from "../ui/icons";
import { useDragOrder } from "../use-drag-order";

type Look = Extract<Pending, { kind: "look" }>;

/** Brings a panel into view when it opens, as it's what the game is waiting on. */
function useShowOnOpen<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    ref.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, []);
  return ref;
}

/**
 * A "look at the top X" effect: the cards face up, the ones that can be picked, then the order the rest go
 * back in. Picking none is allowed.
 */
export function LookPanel({
  deck,
  look,
  play,
  onEnlarge,
  onDone,
}: {
  deck: Deck;
  look: Look;
  play: CardPlay;
  onEnlarge: (card: CatalogCard) => void;
  /** Places in look.cards: the picks, and the rest in order (see resolveLook). */
  onDone: (picks: number[], order: number[]) => void;
}) {
  const ref = useShowOnOpen<HTMLElement>();
  const { effect, cards } = look;
  const [picks, setPicks] = useState<number[]>([]);
  /** Every looked-at card in the order chosen for the rest; picked ones are skipped. */
  const [sequence, setSequence] = useState(() => cards.map((_, i) => i));
  const reasons = useMemo(() => cards.map((number) => whyNot(play, effect.filter, deckCard(number))), [cards, effect, play]);
  const rest = sequence.filter((i) => !picks.includes(i));
  // The same list until the order changes, as the drag hook expects.
  const restKey = rest.join();
  const items = useMemo(() => (restKey ? restKey.split(",").map((id) => ({ id })) : []), [restKey]);
  const setRest = (ids: number[]) => setSequence([...ids, ...picks]);
  const drag = useDragOrder(items, rest.length > 1, (ids) => setRest(ids.map(Number)));
  const versionOf = (number: string) => deckVersion(deck, number) ?? deckCard(number);
  const ordered = effect.rest !== "trash";

  const toggle = (i: number) =>
    setPicks((current) =>
      current.includes(i)
        ? current.filter((p) => p !== i)
        : effect.maxPicks === 1
          ? [i]
          : current.length < effect.maxPicks
            ? [...current, i]
            : current
    );
  const canPick = reasons.some((r) => r === null);
  const place = (n: number) =>
    effect.rest === "bottom"
      ? n === 0
        ? "Very bottom"
        : `${n + 1}${["", "nd", "rd"][n] ?? "th"} from the bottom`
      : n === 0
        ? "Very top"
        : `${n + 1}${["", "nd", "rd"][n] ?? "th"} from the top`;

  return (
    <section
      ref={ref}
      aria-label={`${cardName(look.source)} effect`}
      className="mb-3 scroll-mt-[calc(5rem+var(--safe-top))] rounded-xl border border-accent/50 bg-surface p-3 shadow-floating sm:p-4"
    >
      <p className="text-xs font-semibold uppercase tracking-wide text-link">
        {cardName(look.source)} · {TIMING_LABELS[look.timing]}
      </p>
      <h3 className="mt-0.5 font-bold">
        Top {cards.length} of your deck
        {cards.length < effect.lookCount && <span className="font-normal text-muted"> (only {cards.length} were left)</span>}
      </h3>
      <p className="mt-0.5 text-sm text-muted">
        Add up to {effect.maxPicks} to your hand: {describeFilter(effect.filter)}.{" "}
        {effect.rest === "trash"
          ? "The rest go to the trash."
          : `The rest go to the ${effect.rest} in the order you set.`}
      </p>

      <ul className="mt-3 flex gap-1.5 sm:gap-2.5">
        {cards.map((number, i) => {
          const version = versionOf(number);
          const reason = reasons[i];
          const picked = picks.includes(i);
          return (
            <li key={i} className="relative min-w-0 max-w-32 flex-1">
              <button
                type="button"
                disabled={reason !== null}
                aria-pressed={picked}
                onClick={() => toggle(i)}
                aria-label={`${version?.name ?? number}${reason ? `. Can't pick: ${reason}` : picked ? ". Picked" : ". Pick"}`}
                className={`relative block w-full rounded-md transition duration-(--duration-press) ${
                  reason ? "cursor-not-allowed opacity-40 grayscale" : "hover:-translate-y-1"
                } ${picked ? "-translate-y-1 ring-2 ring-accent ring-offset-2 ring-offset-surface" : ""}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={version?.imageUrl} alt="" className="aspect-[5/7] w-full rounded-md bg-raised object-cover shadow-card" />
                {picked && (
                  <span className="absolute -right-1.5 -top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-accent text-on-accent shadow">
                    <Icon name="check" className="h-3.5 w-3.5" />
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => version && onEnlarge(version)}
                aria-label={`Enlarge ${version?.name ?? number}`}
                className="absolute left-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-ink/60 text-text/80 backdrop-blur-sm hover:text-text touch:h-9 touch:w-9 touch:after:absolute touch:after:-inset-1"
              >
                <Icon name="eye" className="h-3.5 w-3.5" />
              </button>
              <p
                className={`mt-1 line-clamp-2 text-[10px] leading-tight sm:text-[11px] ${reason ? "text-loss" : picked ? "font-semibold text-link" : "text-muted"}`}
              >
                {reason ?? (picked ? "To hand" : "Can pick")}
              </p>
            </li>
          );
        })}
      </ul>
      {!canPick && <p className="mt-2 text-sm text-muted">None of these can be picked.</p>}

      {ordered && rest.length > 0 && (
        <div className="mt-4">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-muted">
              Order for the {effect.rest} {rest.length > 1 && <span className="normal-case">· drag to rearrange</span>}
            </h4>
            {rest.length > 1 && (
              <button
                type="button"
                onClick={() => setRest(shuffle(rest.map(String)).map(Number))}
                className="btn btn-quiet h-8 px-3 text-xs touch:h-11"
              >
                Random order
              </button>
            )}
          </div>
          <ol className="mt-1.5 flex flex-col gap-1">
            {rest.map((i, n) => {
              const version = versionOf(cards[i]);
              return (
                <li
                  key={i}
                  data-item={String(i)}
                  style={{ order: drag.orderOf(String(i)) }}
                  onPointerDown={(e) => drag.startDrag(e, String(i))}
                  className={`flex select-none items-center gap-2 rounded-md border bg-raised/50 py-1 pl-1 pr-2 ${
                    drag.draggingId === String(i) ? "z-10 cursor-grabbing border-line-strong shadow-lift" : "border-line"
                  } ${rest.length > 1 ? "cursor-grab" : ""}`}
                >
                  {rest.length > 1 && (
                    <button
                      type="button"
                      data-grip
                      aria-label={`Move ${version?.name ?? cards[i]}, now ${place(n).toLowerCase()}. Drag it, or use the arrow keys.`}
                      onKeyDown={(e) => drag.moveWithKeys(e, String(i))}
                      className="flex h-8 w-8 shrink-0 cursor-grab touch-none items-center justify-center rounded-md text-muted hover:text-text touch:h-11 touch:w-11"
                    >
                      <Icon name="grip" className="h-4 w-4" />
                    </button>
                  )}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={version?.imageUrl} alt="" draggable={false} className="aspect-[5/7] w-7 rounded-[3px] bg-raised object-cover" />
                  <span className="min-w-0 flex-1 truncate text-sm">{version?.name ?? cards[i]}</span>
                  <span className={`shrink-0 text-[11px] ${n === 0 ? "font-semibold text-text" : "text-muted"}`}>
                    {drag.orderOf(String(i)) === undefined ? place(n) : ""}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" onClick={() => onDone(picks, rest)} className="btn btn-primary max-sm:flex-1">
          <Icon name="check" className="h-4 w-4" />
          {picks.length > 0 ? `Add ${picks.length === 1 ? cardName(cards[picks[0]]) : `${picks.length} cards`} and finish` : "Pick none and finish"}
        </button>
      </div>
    </section>
  );
}

/** A card taken from Life with a Trigger: use it, or add the card to the hand. */
export function TriggerPanel({
  deck,
  card,
  onEnlarge,
  onChoose,
}: {
  deck: Deck;
  card: GameCard;
  onEnlarge: (card: CatalogCard) => void;
  onChoose: (use: boolean) => void;
}) {
  const ref = useShowOnOpen<HTMLElement>();
  const version = deckVersion(deck, card.number) ?? deckCard(card.number);
  const name = cardName(card.number);
  return (
    <section
      ref={ref}
      aria-label={`${name} Trigger`}
      className="mb-3 flex scroll-mt-[calc(5rem+var(--safe-top))] gap-3 rounded-xl border border-accent/50 bg-surface p-3 shadow-floating sm:p-4"
    >
      <button
        type="button"
        onClick={() => version && onEnlarge(version)}
        aria-label={`Enlarge ${version?.name ?? name}`}
        className="w-20 shrink-0 rounded-md sm:w-24"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={version?.imageUrl} alt="" className="aspect-[5/7] w-full rounded-md bg-raised object-cover shadow-card" />
      </button>
      <div className="min-w-0">
        <p className="text-xs font-semibold uppercase tracking-wide text-link">Trigger</p>
        <h3 className="font-bold">{name} came from your Life</h3>
        <p className="mt-0.5 text-sm text-muted">
          Use its Trigger, or add it to your hand instead.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={() => onChoose(true)} className="btn btn-primary">
            Use Trigger
          </button>
          <button type="button" onClick={() => onChoose(false)} className="btn btn-quiet">
            Add to hand
          </button>
        </div>
      </div>
    </section>
  );
}
