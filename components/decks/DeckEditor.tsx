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
import { ConfirmDialog } from "../ConfirmDialog";
import { PageHeader } from "../PageHeader";
import { Icon, type IconName } from "../ui/icons";
import { PillTabs } from "../ui/PillTabs";
import { CardPool } from "./CardPool";
import { DeckColors } from "./DeckColors";
import { RenameDeck } from "./DeckDialogs";
import { DeckPreview } from "./DeckPreview";
import { DonPicker } from "./DonPicker";
import { ImportDeck } from "./ImportDeck";
import { LeaderPicker } from "./LeaderPicker";

const sumPrices = (copies: [CatalogCard | null, number][]) =>
  copies.reduce((sum, [card, count]) => sum + (card?.marketPrice ?? 0) * count, 0);

type DeckDialog = "preview" | "don" | "rename" | "leader" | "import" | "clear";

export function DeckEditor({ deck, decks }: { deck: Deck; decks: Deck[] }) {
  const { uid } = useCollection();
  const { showToast } = useToast();
  const { owned } = useOwnedCopies();
  const [dialog, setDialog] = useState<DeckDialog | null>(null);
  // Versions are only picked from the deck's own list, not from the cards to add.
  const [open, setOpen] = useState<{ card: CatalogCard; inDeck: boolean } | null>(null);
  const openFromPool = useCallback((card: CatalogCard) => setOpen({ card, inDeck: false }), []);
  const openFromDeck = (card: CatalogCard) => setOpen({ card, inDeck: true });
  // Phones show one at a time.
  const [view, setView] = useState<"add" | "deck">("add");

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
          <Link href="/decks" className="btn btn-quiet">
            All decks
          </Link>
        }
      />

      <div className="sticky top-12 z-20 -mx-3 bg-ink px-3 py-2 sm:top-14 sm:-mx-6 sm:px-6 lg:hidden">
        <PillTabs
          label="View"
          value={view}
          options={[
            { value: "add", label: "Add cards" },
            { value: "deck", label: `Deck (${total}/${DECK_SIZE})` },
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
          className={`lg:sticky lg:top-[4.5rem] lg:max-h-[calc(100dvh-5.5rem)] lg:self-start lg:overflow-y-auto ${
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
            onDialog={setDialog}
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
      {dialog === "clear" && (
        <ConfirmDialog
          title="Clear this deck?"
          message={`All ${total} cards will be taken out. The leader and DON!! cards stay. This can't be undone.`}
          confirmLabel="Clear deck"
          onConfirm={() => {
            setDialog(null);
            orWarn(setDeckCards(uid, deck.id, deck.leader, {}));
          }}
          onCancel={() => setDialog(null)}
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
  onDialog: (dialog: DeckDialog) => void;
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

  return (
    <section aria-label="Deck" className="rounded-lg border border-line bg-surface p-3">
      <div className="mb-2 flex min-w-0 items-center gap-0.5">
        <h2 className="min-w-0 text-base font-bold leading-tight [overflow-wrap:anywhere]">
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
          className="btn btn-bare btn-icon shrink-0 text-muted hover:text-text"
        >
          <Icon name="edit" className="h-4 w-4" />
        </button>
      </div>
      {leader ? (
        <div className="flex items-start gap-1">
          <button
            type="button"
            onClick={() => onDialog("leader")}
            title="Change leader"
            className="flex min-w-0 flex-1 items-center gap-3 rounded-md text-left hover:bg-raised"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={(leaderVersion ?? leader).imageUrl} alt="" className="aspect-[5/7] w-16 shrink-0 rounded-md bg-raised object-cover" />
            <span className="min-w-0 flex-1 text-sm">
              <span className="block truncate font-semibold">{(leaderVersion ?? leader).name}</span>
              <span className="flex items-center gap-1.5 text-muted">
                <DeckColors card={leader} />
                Leader · {leader.cardNumber}
              </span>
              <span className={ownsLeader ? "text-gain" : "text-muted"}>{ownsLeader ? "Owned" : "Not owned"}</span>
              <SharedLabel count={1} uses={otherUses.get(deck.leader)} owned={owned.get(deck.leader) ?? 0} />
              <span className="sr-only">Change leader</span>
            </span>
          </button>
          <button
            type="button"
            onClick={() => onOpen(leader)}
            aria-label={`${leader.name} card details and versions`}
            title="Card details and versions"
            className="btn btn-bare btn-icon shrink-0 text-muted hover:text-text"
          >
            <Icon name="info" className="h-4 w-4" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => onDialog("leader")}
          className="flex w-full items-center gap-3 rounded-md text-left hover:bg-raised"
        >
          <span className="flex aspect-[5/7] w-16 shrink-0 items-center justify-center rounded-md border border-dashed border-line-strong text-muted">
            <Icon name="plus" className="h-5 w-5" />
          </span>
          <span className="text-sm font-semibold">Pick a leader</span>
        </button>
      )}

      <div role="group" aria-label="Change this deck" className="mt-3 flex flex-wrap gap-1.5">
        {rows.length > 0 && (
          <PanelButton icon="eye" onClick={() => onDialog("preview")}>
            Deck preview
          </PanelButton>
        )}
        <PanelButton icon="plus" onClick={() => onDialog("import")}>
          Import list
        </PanelButton>
        {rows.length > 0 && <CopyList deck={deck} rows={rows} />}
        {rows.length > 0 && (
          <PanelButton icon="close" danger onClick={() => onDialog("clear")}>
            Clear deck
          </PanelButton>
        )}
      </div>

      {problems.length === 0 ? (
        <p className="mt-3 flex items-center gap-2 text-sm font-semibold text-gain">
          <Icon name="done" className="h-4 w-4" />
          Complete: {DECK_SIZE} cards
        </p>
      ) : (
        <ul className="mt-3 text-sm font-semibold">
          {problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
      {rule && <p className="mt-2 text-sm text-muted">This leader&apos;s decks {rule}. Check this yourself.</p>}

      {rows.length === 0 && donSection}

      {rows.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted">Add cards with the + buttons.</p>
      ) : (
        <>
          <CostCurve rows={rows} />
          <ul className="mt-3 divide-y divide-line border-y border-line">
            {rows.map((r) => (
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
          {donSection}
          <DeckActions leader={leader} rows={rows} don={don} ownsLeader={ownsLeader} />
        </>
      )}
    </section>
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

/** How many cards the deck has at each cost. */
function CostCurve({ rows }: { rows: DeckRow[] }) {
  const counts = Array.from({ length: 11 }, () => 0);
  for (const r of rows) counts[Math.min(10, Number(r.card.cost) || 0)] += r.count;
  const highest = Math.max(...counts);
  return (
    <div className="mt-3">
      <h3 className="text-xs text-muted">Cards by cost</h3>
      <ol className="mt-1 flex gap-0.5 text-center text-xs">
        {counts.map((n, cost) => (
          <li key={cost} className="flex-1" title={`Cost ${cost}: ${n}`}>
            <span className="sr-only">
              Cost {cost}: {n}
            </span>
            <span aria-hidden="true" className="flex h-16 flex-col justify-end">
              {n > 0 && <span className="font-semibold">{n}</span>}
              <span className="rounded-t bg-faint" style={{ height: `${(n / highest) * 70}%` }} />
            </span>
            <span aria-hidden="true" className="block border-t border-line pt-0.5 text-muted">
              {cost}
            </span>
          </li>
        ))}
      </ol>
    </div>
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
    <PanelButton icon={copied ? "check" : "copy"} onClick={copy}>
      {copied ? "Copied" : "Copy list"}
    </PanelButton>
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
