"use client";

import { FirebaseError } from "firebase/app";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useCollection } from "@/lib/collection-context";
import { createDeck, DECK_SIZE, deckCount, deckVersion, subscribeToDecks, type Deck } from "@/lib/decks";
import { plainTitle } from "@/lib/portfolio";
import { useToast } from "@/lib/toast-context";
import type { CatalogCard } from "@/lib/types";
import { useOwnedCopies } from "@/lib/use-owned-copies";
import { CardGridSkeleton, EmptyState } from "./CardGrid";
import { DeckColors } from "./decks/DeckColors";
import { DeckEditor } from "./decks/DeckEditor";
import { ImportDeck } from "./decks/ImportDeck";
import { LeaderPicker } from "./decks/LeaderPicker";
import { PageHeader } from "./PageHeader";
import { Icon } from "./ui/icons";

/** Every deck, or the one in /decks?id=<deck ID>. */
export default function DecksPage() {
  const { uid, loading } = useCollection();
  const { showToast } = useToast();
  const { owned } = useOwnedCopies();
  const router = useRouter();
  const id = useSearchParams().get("id");
  const [decks, setDecks] = useState<Deck[] | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [dialog, setDialog] = useState<"new" | "import" | null>(null);
  useEffect(() => subscribeToDecks(uid, setDecks, setError), [uid]);

  function create(leader: CatalogCard, cards: Deck["cards"] = {}) {
    setDialog(null);
    const deck = createDeck(uid, plainTitle(leader.name).slice(0, 40), leader.cardNumber, cards);
    deck.saved.catch(() => showToast({ message: "Your deck didn't save. Check your connection and try again." }));
    router.push(`/decks?id=${deck.id}`);
  }

  if (error || !decks || loading) {
    return (
      <>
        <PageHeader title="Deck Building" stats={[]} />
        {error ? (
          <EmptyState
            title="Your decks didn't load"
            action={
              <button type="button" onClick={() => window.location.reload()} className="btn btn-primary">
                Reload
              </button>
            }
          >
            {error instanceof FirebaseError && error.code === "permission-denied"
              ? "The database refused to open them. Its rules may be out of date."
              : "Check your connection, then reload the page."}
          </EmptyState>
        ) : (
          <CardGridSkeleton />
        )}
      </>
    );
  }

  const open = id && decks.find((d) => d.id === id);
  if (open) return <DeckEditor key={open.id} deck={open} decks={decks} />;

  const newButtons = (
    <div className="flex gap-1 sm:gap-2">
      <button type="button" onClick={() => setDialog("import")} className="btn btn-quiet">
        Import
      </button>
      <button type="button" onClick={() => setDialog("new")} className="btn btn-add">
        <Icon name="plus" className="h-4 w-4" />
        New deck
      </button>
    </div>
  );
  return (
    <>
      <PageHeader
        title="Deck Building"
        stats={decks.length > 0 ? [{ value: String(decks.length), label: decks.length === 1 ? "deck" : "decks" }] : []}
        actions={decks.length > 0 && !id && newButtons}
      />
      {id ? (
        <EmptyState
          title="Deck not found"
          action={
            <Link href="/decks" className="btn btn-primary">
              See all decks
            </Link>
          }
        >
          It may have been deleted.
        </EmptyState>
      ) : decks.length === 0 ? (
        <EmptyState title="No decks yet" action={newButtons}>
          Pick a leader, then add {DECK_SIZE} cards. You&apos;ll see which ones you own and what the rest cost.
        </EmptyState>
      ) : (
        <ul className="grid gap-3 pt-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {decks.map((d) => (
            <DeckTile key={d.id} deck={d} owned={owned} />
          ))}
        </ul>
      )}
      {dialog === "new" && (
        <LeaderPicker title="Pick a leader" onPick={(leader) => create(leader)} onClose={() => setDialog(null)} />
      )}
      {dialog === "import" && <ImportDeck onImport={create} onClose={() => setDialog(null)} />}
    </>
  );
}

function DeckTile({ deck, owned }: { deck: Deck; owned: Map<string, number> }) {
  const leader = deckVersion(deck, deck.leader);
  const total = deckCount(deck);
  const have = Object.entries(deck.cards).reduce((sum, [n, count]) => sum + Math.min(count, owned.get(n) ?? 0), 0);
  return (
    <li>
      <Link
        href={`/decks?id=${deck.id}`}
        className="flex h-full gap-3 rounded-lg border border-line bg-surface p-2.5 transition-colors duration-150 hover:bg-raised"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={leader?.imageUrl} alt="" className="aspect-[5/7] w-20 shrink-0 self-start rounded-md bg-raised object-cover" />
        <span className="min-w-0 flex-1 py-0.5">
          <span className="line-clamp-2 text-lg font-bold leading-tight">{deck.name}</span>
          <span className="mt-1 flex items-center gap-1.5 text-sm text-muted">
            <DeckColors card={leader} />
            {deck.leader}
          </span>
          <span className="mt-2 block text-sm font-semibold">
            {total}/{DECK_SIZE} cards
          </span>
          {total > 0 && <span className="block text-sm text-gain">You own {have}</span>}
        </span>
      </Link>
    </li>
  );
}
