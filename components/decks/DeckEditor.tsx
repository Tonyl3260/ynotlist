"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { DON_RARITY } from "@/lib/blocks";
import { findBasePrinting, getCardVersions } from "@/lib/catalog";
import { useCollection } from "@/lib/collection-context";
import {
  coversAllDecks,
  DECK_SIZE,
  DON_SIZE,
  donRows,
  deckCard,
  deckList,
  deckProblems,
  deckRows,
  deckVersion,
  leaderRule,
  maxCopies,
  missingChanges,
  setDeckCards,
  setDeckCopies,
  setDeckDon,
  setDeckLeader,
  setDeckVersion,
  usesInOtherDecks,
  type Deck,
  type DeckRow,
  type DeckUse,
} from "@/lib/decks";
import { formatMoney } from "@/lib/tcgplayer";
import { useToast } from "@/lib/toast-context";
import type { CatalogCard } from "@/lib/types";
import { useOwnedCopies } from "@/lib/use-owned-copies";
import { CatalogPopout } from "../CatalogPopout";
import { PageHeader } from "../PageHeader";
import { Icon, IconSwap, type IconName } from "../ui/icons";
import { PillTabs } from "../ui/PillTabs";
import { CardPool } from "./CardPool";
import { DeckColors } from "./DeckColors";
import { DeckMeter, LeaderBanner, leaderName } from "./DeckArt";
import { RenameDeck } from "./DeckDialogs";
import { DeckPreview } from "./DeckPreview";
import { DonPicker } from "./DonPicker";
import { ImportDeck } from "./ImportDeck";
import { LeaderPicker } from "./LeaderPicker";

const sumPrices = (copies: [CatalogCard | null, number][]) =>
  copies.reduce((sum, [card, count]) => sum + (card?.marketPrice ?? 0) * count, 0);

type DeckDialog = "preview" | "don" | "rename" | "leader" | "import";

export function DeckEditor({ deck, decks }: { deck: Deck; decks: Deck[] }) {
  const { uid } = useCollection();
  const { showToast } = useToast();
  const { owned } = useOwnedCopies();
  const [dialog, setDialog] = useState<DeckDialog | null>(null);
  // Versions are only picked from the deck's own list, not from the cards to add.
  const [open, setOpen] = useState<{ card: CatalogCard; inDeck: boolean } | null>(null);
  const openFromPool = useCallback((card: CatalogCard) => setOpen({ card, inDeck: false }), []);
  const openFromDeck = (card: CatalogCard) => setOpen({ card, inDeck: true });
  // Phones show one at a time, starting with the deck itself.
  const [view, setView] = useState<"add" | "deck">("deck");

  const leader = deckCard(deck.leader);
  const leaderVersion = deckVersion(deck, deck.leader);
  const rows = useMemo(() => deckRows(deck, owned), [deck, owned]);
  const don = useMemo(() => donRows(deck, owned), [deck, owned]);
  const total = rows.reduce((sum, r) => sum + r.count, 0);
  const otherUses = useMemo(() => usesInOtherDecks(decks, deck.id), [decks, deck.id]);

  const orWarn = useCallback(
    (work: Promise<void>) =>
      void work.catch(() => showToast({ message: "That didn't save. Check your connection and try again." })),
    [showToast]
  );
  const setCount = useCallback(
    (cardNumber: string, count: number) => orWarn(setDeckCopies(uid, deck.id, cardNumber, count)),
    [uid, deck.id, orWarn]
  );
  const setDon = (cardNumber: string, count: number) => orWarn(setDeckDon(uid, deck.id, cardNumber, count));
  // Right away, with Undo on the toast. The leader and DON!! cards stay.
  function clearDeck() {
    const { leader: was, cards } = deck;
    orWarn(setDeckCards(uid, deck.id, was, {}));
    showToast({
      message: `Took all ${total} cards out of ${deck.name}.`,
      action: { label: "Undo", onAction: () => orWarn(setDeckCards(uid, deck.id, was, cards)) },
    });
  }
  const openDialog = (next: DeckDialog | "clear") => (next === "clear" ? clearDeck() : setDialog(next));

  return (
    <>
      <PageHeader
        title={deck.name}
        onTitleClick={() => setDialog("rename")}
        titleClickLabel={`Rename ${deck.name}`}
        titleAction={
          <button
            type="button"
            onClick={() => setDialog("rename")}
            aria-label={`Rename ${deck.name}`}
            title="Rename"
            className="btn btn-bare btn-icon text-muted hover:text-text"
          >
            <Icon name="edit" className="h-4 w-4" />
          </button>
        }
        stats={[
          { value: `${total}/${DECK_SIZE}`, label: "cards" },
          { value: formatMoney(sumPrices([[leaderVersion, 1], ...[...rows, ...don].map((r): [CatalogCard, number] => [r.version, r.count])])), label: "total" },
        ]}
        actions={
          // The list puts itself back where it was scrolled to.
          <Link href="/decks" scroll={false} className="btn btn-quiet">
            All decks
          </Link>
        }
      />

      <div className="sticky top-[calc(3rem+var(--safe-top))] z-20 -mx-3 bg-ink px-3 py-2 sm:top-[calc(3.5rem+var(--safe-top))] sm:-mx-6 sm:px-6 lg:hidden">
        <PillTabs
          label="View"
          value={view}
          options={[
            { value: "deck", label: `Deck (${total}/${DECK_SIZE})` },
            { value: "add", label: "Add cards" },
          ]}
          onChange={setView}
        />
      </div>

      <div className="grid gap-6 pt-2 lg:grid-cols-[minmax(0,1fr)_23rem] min-[105rem]:grid-cols-[minmax(0,1fr)_28rem]">
        <div className={view === "add" ? "" : "max-lg:hidden"}>
          {leader ? (
            <CardPool leader={leader} counts={deck.cards} owned={owned} onCount={setCount} onOpen={openFromPool} />
          ) : (
            <div className="py-12 text-center text-sm text-muted">
              <p>Pick a leader first. Its colors decide which cards the deck can have.</p>
              <button type="button" onClick={() => setDialog("leader")} className="btn btn-primary mt-3">
                Pick a leader
              </button>
            </div>
          )}
        </div>
        <div
          className={`lg:sticky lg:top-[calc(4.5rem+var(--safe-top))] lg:max-h-[calc(100svh-5.5rem-var(--safe-top))] lg:self-start lg:overflow-y-auto ${
            view === "deck" ? "" : "max-lg:hidden"
          }`}
        >
          <DeckPanel
            deck={deck}
            leader={leader}
            leaderVersion={leaderVersion}
            rows={rows}
            don={don}
            owned={owned}
            otherUses={otherUses}
            onCount={setCount}
            onDon={setDon}
            onOpen={openFromDeck}
            onDialog={openDialog}
          />
        </div>
      </div>

      {open && (
        <CatalogPopout
          key={open.card.cardNumber}
          card={(open.inDeck && deckVersion(deck, open.card.cardNumber)) || open.card}
          note={(version) => (
            <>
              {open.card.cardNumber !== deck.leader && open.card.rarity !== DON_RARITY && (
                <CountChoice
                  card={open.card}
                  count={deck.cards[open.card.cardNumber] ?? 0}
                  onCount={(count) => setCount(open.card.cardNumber, count)}
                />
              )}
              {open.inDeck && (
                <VersionChoice
                  shown={version}
                  current={deckVersion(deck, version.cardNumber)}
                  onUse={() => {
                    const isUsual = version === deckCard(version.cardNumber);
                    orWarn(setDeckVersion(uid, deck.id, version.cardNumber, isUsual ? null : version.productId));
                  }}
                />
              )}
              <OtherDecks
                count={open.card.cardNumber === deck.leader ? 1 : (deck.cards[open.card.cardNumber] ?? 0)}
                uses={otherUses.get(open.card.cardNumber) ?? []}
                owned={owned.get(open.card.cardNumber) ?? 0}
              />
            </>
          )}
          onClose={() => setOpen(null)}
        />
      )}
      {dialog === "preview" && (
        <DeckPreview name={deck.name} leader={leaderVersion} rows={rows} don={don} onClose={() => setDialog(null)} />
      )}
      {dialog === "don" && (
        <DonPicker don={deck.don} owned={owned} onCount={setDon} onClose={() => setDialog(null)} />
      )}
      {dialog === "rename" && <RenameDeck deck={deck} onClose={() => setDialog(null)} />}
      {dialog === "leader" && (
        <LeaderPicker
          title={leader ? "Change leader" : "Pick a leader"}
          onPick={(c) => {
            setDialog(null);
            orWarn(setDeckLeader(uid, deck.id, c.cardNumber));
          }}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === "import" && (
        <ImportDeck
          currentLeader={leader}
          onImport={(newLeader, cards) => {
            setDialog(null);
            orWarn(setDeckCards(uid, deck.id, newLeader.cardNumber, cards));
          }}
          onClose={() => setDialog(null)}
        />
      )}
    </>
  );
}

/** Green if there are enough copies for every deck at once, red if they have to share. */
const sharedTone = (count: number, uses: DeckUse[], owned: number) =>
  coversAllDecks(count, uses, owned) ? "text-gain" : "text-loss";

function SharedLabel({ count, uses, owned }: { count: number; uses: DeckUse[] | undefined; owned: number }) {
  if (!uses) return null;
  return (
    <span className={`block truncate text-xs font-semibold ${sharedTone(count, uses, owned)}`}>
      Also in {uses.length === 1 ? "another deck" : `${uses.length} other decks`}
    </span>
  );
}

/** In the card popout: how many copies are in the deck. */
function CountChoice({ card, count, onCount }: { card: CatalogCard; count: number; onCount: (count: number) => void }) {
  return (
    <div className="flex items-center gap-3 text-sm">
      <span className="font-semibold">In this deck</span>
      <div className="flex items-center">
        <button
          type="button"
          onClick={() => onCount(count - 1)}
          disabled={count === 0}
          aria-label={`Take out one ${card.name}`}
          className="btn btn-quiet btn-icon"
        >
          <Icon name="minus" className="h-3.5 w-3.5" />
        </button>
        <span aria-live="polite" className="w-8 text-center text-lg font-bold">
          {count}
        </span>
        <button
          type="button"
          onClick={() => onCount(count + 1)}
          disabled={count >= maxCopies(card)}
          aria-label={`Add one ${card.name}`}
          className="btn btn-quiet btn-icon"
        >
          <Icon name="plus" className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

/** In the card popout: puts the version that's showing in the deck. */
function VersionChoice({
  shown,
  current,
  onUse,
}: {
  shown: CatalogCard;
  current: CatalogCard | null;
  onUse: () => void;
}) {
  if (getCardVersions(shown.cardNumber).length < 2) return null;
  if (shown === current) {
    return (
      <p className="text-sm">
        <span className="font-semibold text-gain">This version is in your deck.</span>{" "}
        <span className="text-muted">Click another one under Versions to change it.</span>
      </p>
    );
  }
  return (
    <button type="button" onClick={onUse} className="btn btn-primary">
      Use this version in the deck
    </button>
  );
}

/** In the card popout: which other decks have the card, and whether there are enough copies for all of them. */
function OtherDecks({ count, uses, owned }: { count: number; uses: DeckUse[]; owned: number }) {
  if (uses.length === 0) return null;
  const total = uses.reduce((sum, u) => sum + u.count, count);
  return (
    <div className="rounded-lg border border-line p-3 text-sm">
      <p className="font-semibold">{count > 0 ? "Also used in" : "Used in"}</p>
      <ul>
        {uses.map(({ deck, count: copies }) => (
          <li key={deck.id}>
            <Link href={`/decks?id=${deck.id}`} className="text-link underline-offset-2 hover:underline">
              {deck.name}
            </Link>{" "}
            <span className="text-muted">
              {copies} {copies === 1 ? "copy" : "copies"}
            </span>
          </li>
        ))}
      </ul>
      <p className={`mt-1 font-semibold ${sharedTone(count, uses, owned)}`}>
        You own {owned}. Your decks use {total} in all.
      </p>
    </div>
  );
}

function DeckPanel({
  deck,
  leader,
  leaderVersion,
  rows,
  don,
  owned,
  otherUses,
  onCount,
  onDon,
  onOpen,
  onDialog,
}: {
  deck: Deck;
  leader: CatalogCard | null;
  /** The version picked for this deck. */
  leaderVersion: CatalogCard | null;
  rows: DeckRow[];
  don: DeckRow[];
  owned: Map<string, number>;
  otherUses: Map<string, DeckUse[]>;
  onCount: (cardNumber: string, count: number) => void;
  onDon: (cardNumber: string, count: number) => void;
  onOpen: (card: CatalogCard) => void;
  onDialog: (dialog: DeckDialog | "clear") => void;
}) {
  const problems = deckProblems(rows, leader, don);
  const donCount = don.reduce((sum, r) => sum + r.count, 0);
  const rule = leaderRule(leader);
  const ownsLeader = (owned.get(deck.leader) ?? 0) > 0;

  const donSection = (
    <section aria-labelledby="deck-don" className="mt-3 rounded-lg border border-line p-2.5">
      <div className="flex items-center justify-between gap-2">
        <h3 id="deck-don" className="text-sm font-semibold">
          DON!! cards {donCount}/{DON_SIZE}
        </h3>
        <PanelButton icon={don.length > 0 ? "edit" : "plus"} onClick={() => onDialog("don")}>
          {don.length > 0 ? "Change" : "Pick DON!!"}
        </PanelButton>
      </div>
      {don.length > 0 && (
        <ul className="mt-1 divide-y divide-line">
          {don.map((r) => (
            <DeckCardRow
              key={r.card.cardNumber}
              row={r}
              uses={undefined}
              totalOwned={r.owned}
              isFull={donCount >= DON_SIZE}
              onCount={onDon}
              onOpen={onOpen}
            />
          ))}
        </ul>
      )}
    </section>
  );

  const shownLeader = leaderVersion ?? leader;
  const total = rows.reduce((sum, r) => sum + r.count, 0);
  const have = rows.reduce((sum, r) => sum + r.owned, 0);

  return (
    <section aria-label="Deck" className="overflow-hidden rounded-lg border border-line bg-surface">
      <LeaderBanner card={shownLeader} className="h-20" />
      <div className="relative px-3 pb-3">
        {leader ? (
          <button
            type="button"
            onClick={() => onDialog("leader")}
            aria-label={`Leader: ${leader.name}. Change leader`}
            title="Change leader"
            className="group/leader absolute -top-12 left-3 w-[4.5rem] overflow-hidden rounded-md shadow-card ring-1 ring-white/10"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={shownLeader!.imageUrl} alt="" className="aspect-[5/7] w-full bg-raised object-cover" />
            <span className="absolute inset-0 flex items-end justify-center bg-ink/60 pb-1.5 text-[11px] font-bold opacity-0 transition-opacity duration-(--duration-press) group-hover/leader:opacity-100 group-focus-visible/leader:opacity-100">
              Change
            </span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onDialog("leader")}
            className="absolute -top-12 left-3 flex aspect-[5/7] w-[4.5rem] flex-col items-center justify-center gap-1 rounded-md border border-dashed border-line-strong bg-surface text-[11px] font-semibold text-muted hover:text-text"
          >
            <Icon name="plus" className="h-5 w-5" />
            Leader
          </button>
        )}

        <div className="flex min-h-14 items-start gap-1 pl-[5.25rem] pt-1.5">
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-center gap-0.5">
              <h2 className="min-w-0 text-lg font-black leading-tight [overflow-wrap:anywhere]">
                <button
                  type="button"
                  onClick={() => onDialog("rename")}
                  className="cursor-text rounded-sm text-left hover:underline hover:decoration-faint hover:underline-offset-4"
                >
                  {deck.name}
                </button>
              </h2>
              <button
                type="button"
                onClick={() => onDialog("rename")}
                aria-label={`Rename ${deck.name}`}
                title="Rename"
                className="btn btn-bare btn-icon -my-1 min-h-8! w-8! shrink-0 text-muted hover:text-text"
              >
                <Icon name="edit" className="h-3.5 w-3.5" />
              </button>
            </div>
            {leader ? (
              <p className="mt-0.5 flex min-w-0 items-center gap-1.5 text-xs text-muted">
                <DeckColors card={leader} />
                <span className="truncate">
                  {leaderName(shownLeader!)} · {leader.cardNumber} ·{" "}
                  <span className={ownsLeader ? "text-gain" : ""}>{ownsLeader ? "Owned" : "Not owned"}</span>
                </span>
              </p>
            ) : (
              <p className="mt-0.5 text-xs text-muted">Pick a leader to start.</p>
            )}
            {leader && (
              <SharedLabel count={1} uses={otherUses.get(deck.leader)} owned={owned.get(deck.leader) ?? 0} />
            )}
          </div>
          {leader && (
            <button
              type="button"
              onClick={() => onOpen(leader)}
              aria-label={`${leader.name} card details and versions`}
              title="Card details and versions"
              className="btn btn-bare btn-icon -mr-1 min-h-8! w-8! shrink-0 text-muted hover:text-text"
            >
              <Icon name="info" className="h-4 w-4" />
            </button>
          )}
        </div>

        <dl className="mt-3 grid grid-cols-3 gap-px overflow-hidden rounded-md border border-line bg-line text-center">
          <Stat label="Cards" value={total} of={DECK_SIZE} tone={total === DECK_SIZE ? "good" : total > DECK_SIZE ? "bad" : undefined} />
          <Stat label="Owned" value={have} of={total} tone={total > 0 && have === total ? "good" : undefined} />
          <Stat label="DON!!" value={donCount} of={DON_SIZE} tone={donCount === DON_SIZE ? "good" : donCount > DON_SIZE ? "bad" : undefined} />
        </dl>
        <DeckMeter total={total} owned={have} className="mt-2" />

        {problems.length === 0 ? (
          <p className="mt-2.5 flex items-center gap-1.5 text-sm font-semibold text-gain">
            <Icon name="done" className="h-4 w-4" />
            Ready to play
          </p>
        ) : (
          <ul className="mt-2.5 space-y-0.5 text-sm">
            {problems.map((p) => (
              <li key={p} className="flex items-start gap-1.5">
                <span aria-hidden="true" className="mt-[0.45rem] h-1.5 w-1.5 shrink-0 rounded-full bg-line-strong" />
                {p}
              </li>
            ))}
          </ul>
        )}
        {rule && (
          <p className="mt-2 rounded-md bg-raised px-2.5 py-2 text-xs text-muted">
            This leader&apos;s decks {rule}. Check this yourself.
          </p>
        )}

        <div role="group" aria-label="Change this deck" className="mt-3 grid auto-cols-fr grid-flow-col gap-1.5">
          {rows.length > 0 && (
            <ToolButton icon="eye" onClick={() => onDialog("preview")}>
              Preview
            </ToolButton>
          )}
          <ToolButton icon="plus" onClick={() => onDialog("import")}>
            Import list
          </ToolButton>
          {rows.length > 0 && <CopyList deck={deck} rows={rows} />}
          {rows.length > 0 && (
            <ToolButton icon="close" danger onClick={() => onDialog("clear")}>
              Clear
            </ToolButton>
          )}
        </div>

        {rows.length === 0 ? (
          <>
            {donSection}
            <EmptyDeck hasLeader={!!leader} />
          </>
        ) : (
          <>
            <CostCurve rows={rows} />
            <DeckCards rows={rows} otherUses={otherUses} owned={owned} onCount={onCount} onOpen={onOpen} />
            {donSection}
            <DeckActions leader={leader} rows={rows} don={don} ownsLeader={ownsLeader} />
          </>
        )}
      </div>
    </section>
  );
}

function Stat({ label, value, of, tone }: { label: string; value: number; of: number; tone?: "good" | "bad" }) {
  return (
    <div className="bg-surface px-1 py-1.5">
      <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted">{label}</dt>
      <dd className={`text-lg font-black leading-tight ${tone === "good" ? "text-gain" : tone === "bad" ? "text-loss" : ""}`}>
        {of === 0 ? (
          <span className="text-muted">–</span>
        ) : (
          <>
            {value}
            <span className="text-xs font-semibold text-muted">/{of}</span>
          </>
        )}
      </dd>
    </div>
  );
}

/** Before any cards are in: three empty card slots. */
function EmptyDeck({ hasLeader }: { hasLeader: boolean }) {
  return (
    <div className="mt-4 flex flex-col items-center py-6 text-center">
      <div aria-hidden="true" className="flex -space-x-5">
        {[-8, 0, 8].map((turn) => (
          <span
            key={turn}
            className="aspect-[5/7] w-12 rounded-md border border-dashed border-line-strong bg-raised"
            style={{ transform: `rotate(${turn}deg) translateY(${Math.abs(turn) / 2}px)` }}
          />
        ))}
      </div>
      <p className="mt-4 text-sm font-semibold">No cards yet</p>
      <p className="mt-1 max-w-56 text-sm text-muted">
        {hasLeader ? "Add cards with the + buttons, or import a list." : "Pick a leader, then add cards."}
      </p>
    </div>
  );
}

/** `done` swaps the icon for a check and pulses once, after it really worked. */
function ToolButton({
  icon,
  danger = false,
  done = false,
  onClick,
  children,
}: {
  icon: IconName;
  danger?: boolean;
  done?: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`btn btn-quiet h-auto! min-h-11! flex-col gap-1! rounded-md! px-1! py-2 text-xs! leading-none ${
        danger ? "text-loss!" : ""
      } ${done ? "pulse" : ""}`}
    >
      <IconSwap off={icon} on="check" isOn={done} className="h-4 w-4" />
      {children}
    </button>
  );
}

function PanelButton({
  icon,
  danger = false,
  onClick,
  children,
}: {
  icon: IconName;
  danger?: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`btn btn-quiet min-h-8! gap-1.5! px-2.5! text-xs! touch:min-h-11! ${danger ? "text-loss!" : ""}`}
    >
      <Icon name={icon} className="h-3.5 w-3.5" />
      {children}
    </button>
  );
}

function DeckCardRow({
  row: { card, version, count, owned },
  uses,
  totalOwned,
  isFull = count >= maxCopies(card),
  onCount,
  onOpen,
}: {
  row: DeckRow;
  uses: DeckUse[] | undefined;
  /** Can be more than this deck needs. */
  totalOwned: number;
  /** No more copies fit. */
  isFull?: boolean;
  onCount: (cardNumber: string, count: number) => void;
  onOpen: (card: CatalogCard) => void;
}) {
  return (
    <li className="flex items-center gap-2 py-1 text-sm">
      <button
        type="button"
        onClick={() => onOpen(card)}
        className="flex min-w-0 flex-1 items-center gap-2.5 rounded-sm text-left underline-offset-2 hover:underline"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={version.imageUrl}
          alt=""
          loading="lazy"
          className="aspect-[5/7] w-10 shrink-0 rounded-sm bg-raised object-cover"
        />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{version.name}</span>
          <span className="block truncate text-xs text-muted">
            {card.rarity === DON_RARITY ? card.set : card.cardNumber} ·{" "}
            <span className={owned === count ? "text-gain" : ""}>
              {owned === count ? "Owned" : `Own ${owned} of ${count}`}
            </span>
          </span>
          <SharedLabel count={count} uses={uses} owned={totalOwned} />
        </span>
      </button>
      <div className="flex shrink-0 items-center">
        <button
          type="button"
          onClick={() => onCount(card.cardNumber, count - 1)}
          aria-label={`Take out one ${card.name}`}
          className="btn btn-bare btn-icon"
        >
          <Icon name="minus" className="h-3.5 w-3.5" />
        </button>
        <span className="w-5 text-center font-semibold">{count}</span>
        <button
          type="button"
          onClick={() => onCount(card.cardNumber, count + 1)}
          disabled={isFull}
          aria-label={`Add one ${card.name}`}
          className="btn btn-bare btn-icon"
        >
          <Icon name="plus" className="h-3.5 w-3.5" />
        </button>
      </div>
    </li>
  );
}

const costOf = (card: CatalogCard) => Math.min(10, Number(card.cost) || 0);

/** How many cards the deck has at each cost, its average cost and its counters. */
function CostCurve({ rows }: { rows: DeckRow[] }) {
  const counts = Array.from({ length: 11 }, () => 0);
  let costs = 0;
  let total = 0;
  const counters = { 1000: 0, 2000: 0 };
  for (const r of rows) {
    counts[costOf(r.card)] += r.count;
    costs += costOf(r.card) * r.count;
    total += r.count;
    if (r.card.counter === 1000 || r.card.counter === 2000) counters[r.card.counter] += r.count;
  }
  const highest = Math.max(...counts);
  return (
    <section aria-labelledby="deck-curve" className="mt-4">
      <div className="flex items-baseline justify-between gap-2">
        <h3 id="deck-curve" className="text-xs font-semibold uppercase tracking-wide text-muted">
          Cost curve
        </h3>
        <p className="flex gap-3 text-xs text-muted">
          <span>
            Avg <span className="font-bold text-text">{(costs / total).toFixed(1)}</span>
          </span>
          <span title="Cards with a +1000 counter">
            +1k <span className="font-bold text-text">{counters[1000]}</span>
          </span>
          <span title="Cards with a +2000 counter">
            +2k <span className="font-bold text-text">{counters[2000]}</span>
          </span>
        </p>
      </div>
      <ol className="mt-2 flex gap-1 text-center text-xs">
        {counts.map((n, cost) => (
          <li key={cost} className="flex-1" title={`Cost ${cost}${cost === 10 ? "+" : ""}: ${n}`}>
            <span className="sr-only">
              Cost {cost}: {n}
            </span>
            <span aria-hidden="true" className="flex h-16 flex-col justify-end">
              {n > 0 && <span className="mb-0.5 text-[11px] font-bold">{n}</span>}
              <span
                className={`rounded-t-sm transition-[height] duration-(--duration-move) ease-out ${n > 0 ? "bg-accent" : "bg-raised"}`}
                style={{ height: n > 0 ? `${(n / highest) * 72}%` : "2px" }}
              />
            </span>
            <span aria-hidden="true" className="block pt-1 text-[11px] text-muted">
              {cost}
              {cost === 10 && "+"}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** The deck's cards, as rows grouped by cost or as pictures. */
function DeckCards({
  rows,
  otherUses,
  owned,
  onCount,
  onOpen,
}: {
  rows: DeckRow[];
  otherUses: Map<string, DeckUse[]>;
  owned: Map<string, number>;
  onCount: (cardNumber: string, count: number) => void;
  onOpen: (card: CatalogCard) => void;
}) {
  const [layout, setLayout] = useState<"list" | "cards">("list");
  const groups = useMemo(() => {
    const byCost = new Map<number, DeckRow[]>();
    for (const r of rows) byCost.set(costOf(r.card), [...(byCost.get(costOf(r.card)) ?? []), r]);
    return [...byCost];
  }, [rows]);

  return (
    <section aria-labelledby="deck-cards" className="mt-4">
      <div className="flex items-center justify-between gap-2">
        <h3 id="deck-cards" className="text-xs font-semibold uppercase tracking-wide text-muted">
          {rows.length} different cards
        </h3>
        <div role="group" aria-label="Show cards as" className="flex rounded-full border border-line bg-ink p-0.5">
          {(["list", "cards"] as const).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={layout === value}
              onClick={() => setLayout(value)}
              className={`press flex h-7 items-center gap-1 rounded-full px-2.5 text-xs font-semibold touch:h-11 touch:px-4 ${
                layout === value ? "bg-hover text-text" : "text-muted hover:text-text"
              }`}
            >
              <Icon name={value === "list" ? "list" : "catalog"} className="h-3.5 w-3.5" />
              {value === "list" ? "List" : "Cards"}
            </button>
          ))}
        </div>
      </div>
      {layout === "list" ? (
        <div className="mt-1">
          {groups.map(([cost, group]) => (
            <div key={cost}>
              <h4 className="mt-2 flex items-center gap-2 text-[11px] font-semibold text-muted">
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-raised text-text">
                  {cost}
                  {cost === 10 && "+"}
                </span>
                <span className="sr-only">Cost {cost},</span>
                {group.reduce((sum, r) => sum + r.count, 0)} cards
                <span aria-hidden="true" className="h-px flex-1 bg-line" />
              </h4>
              <ul className="divide-y divide-line">
                {group.map((r) => (
                  <DeckCardRow
                    key={r.card.cardNumber}
                    row={r}
                    uses={otherUses.get(r.card.cardNumber)}
                    totalOwned={owned.get(r.card.cardNumber) ?? 0}
                    onCount={onCount}
                    onOpen={onOpen}
                  />
                ))}
              </ul>
            </div>
          ))}
        </div>
      ) : (
        <ul className="mt-2 grid grid-cols-4 gap-1.5">
          {rows.map(({ card, version, count, owned: have }) => (
            <li key={card.cardNumber}>
              <button
                type="button"
                onClick={() => onOpen(card)}
                title={version.name}
                className="press relative block w-full rounded-md"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={version.imageUrl}
                  alt={version.name}
                  loading="lazy"
                  className="aspect-[5/7] w-full rounded-md bg-raised object-cover"
                />
                <span className="absolute bottom-1 right-1 rounded-full bg-ink/90 px-1.5 text-sm font-black leading-snug text-text">
                  ×{count}
                </span>
                {have < count && (
                  <span
                    title={`Own ${have} of ${count}`}
                    className="absolute bottom-1 left-1 rounded-full bg-ink/90 px-1.5 text-[10px] font-bold leading-5 text-muted"
                  >
                    {have}/{count}
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Puts the list on the clipboard in the format deck simulators read. */
function CopyList({ deck, rows }: { deck: Deck; rows: DeckRow[] }) {
  const { showToast } = useToast();
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(deckList(deck, rows));
      setCopied(true);
    } catch {
      showToast({ message: "Couldn't copy the list. Please try again." });
    }
  }

  return (
    <ToolButton icon="copy" done={copied} onClick={copy}>
      {copied ? "Copied" : "Copy list"}
    </ToolButton>
  );
}

function DeckActions({
  leader,
  rows,
  don,
  ownsLeader,
}: {
  leader: CatalogCard | null;
  rows: DeckRow[];
  don: DeckRow[];
  ownsLeader: boolean;
}) {
  const { cards, actions } = useCollection();
  const { showToast } = useToast();
  const [adding, setAdding] = useState(false);

  const all = leader ? [{ card: leader, version: leader, count: 1, owned: ownsLeader ? 1 : 0 }, ...rows] : rows;
  const withDon = [...all, ...don];
  const missing = withDon.reduce((sum, r) => sum + r.count - r.owned, 0);
  const changes = missingChanges(all, cards);
  const noBase = all.filter((r) => r.count > r.owned && !findBasePrinting(r.card.cardNumber));

  async function addMissing() {
    setAdding(true);
    const results = await Promise.allSettled(
      changes.map(({ card, needed, entry }) =>
        entry ? actions.setNeeded(entry, needed) : actions.addToMissing(findBasePrinting(card.cardNumber)!, needed)
      )
    );
    setAdding(false);
    const failed = results.filter((r) => r.status === "rejected").length;
    if (failed > 0) showToast({ message: `${failed} card${failed === 1 ? "" : "s"} didn't save. Please try again.` });
  }

  return (
    <div className="mt-3 space-y-2">
      <p className="text-sm">
        {missing === 0 ? (
          <span className="font-semibold text-gain">You own every card in this deck.</span>
        ) : (
          <>
            Missing {missing} {missing === 1 ? "copy" : "copies"}:{" "}
            <span className="font-semibold">{formatMoney(sumPrices(withDon.map((r) => [r.card, r.count - r.owned])))}</span> to
            finish
          </>
        )}
      </p>
      {all.some((r) => r.count > r.owned && !noBase.includes(r)) && (
        <button
          type="button"
          onClick={addMissing}
          disabled={adding || changes.length === 0}
          aria-busy={adding}
          className="btn btn-add w-full"
        >
          {adding || changes.length > 0 ? "Add to Playset" : "On your Playset list"}
        </button>
      )}
      {don.some((r) => r.count > r.owned) && (
        <p className="text-sm text-muted">DON!! cards don&apos;t go on your Playset list. Add them to your Wishlist instead.</p>
      )}
      {noBase.length > 0 && (
        <p className="text-sm text-muted">
          No base version, so not added: {noBase.map((r) => r.card.cardNumber).join(", ")}.
        </p>
      )}
    </div>
  );
}
