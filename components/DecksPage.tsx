"use client";

import { FirebaseError } from "firebase/app";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useCollection } from "@/lib/collection-context";
import { createDeck, DECK_SIZE, subscribeToDecks, type Deck } from "@/lib/decks";
import { plainTitle } from "@/lib/portfolio";
import { useToast } from "@/lib/toast-context";
import type { CatalogCard } from "@/lib/types";
import { CardGridSkeleton, EmptyState } from "./CardGrid";
import { DeckEditor } from "./decks/DeckEditor";
import { DeckList, NO_DECK_FILTERS } from "./decks/DeckList";
import { ImportDeck } from "./decks/ImportDeck";
import { LeaderPicker } from "./decks/LeaderPicker";
import { Matchups } from "./decks/Matchups";
import { MulliganTest } from "./decks/MulliganTest";
import { PageHeader } from "./PageHeader";
import { Icon } from "./ui/icons";
import { PillTabs, type PillTab } from "./ui/PillTabs";

type View = "decks" | "matchups" | "mulligan";
const VIEWS: PillTab<View>[] = [
  { value: "decks", label: "My decks" },
  { value: "matchups", label: "Matchups" },
  { value: "mulligan", label: "Mulligan" },
];
const isView = (value: string | null): value is View => VIEWS.some((v) => v.value === value);
const PANEL_ID = "decks-panel";

/**
 * Every deck, the one in /decks?id=<deck ID>, the rank sim matchups at
 * /decks?view=matchups, or the mulligan test at /decks?view=mulligan.
 */
/** Wide enough for two columns on desktop, without stretching across very wide screens. */
const WIDTH = "mx-auto w-full max-w-[87.5rem]";

export default function DecksPage() {
  const { uid, loading } = useCollection();
  const { showToast } = useToast();
  const router = useRouter();
  const searchParams = useSearchParams();
  const id = searchParams.get("id");
  const viewParam = searchParams.get("view");
  const view: View = isView(viewParam) ? viewParam : "decks";
  const [decks, setDecks] = useState<Deck[] | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [dialog, setDialog] = useState<"new" | "import" | null>(null);
  // Kept while a deck is open.
  const [filters, setFilters] = useState(NO_DECK_FILTERS);
  useEffect(() => subscribeToDecks(uid, setDecks, setError), [uid]);

  // Coming back from a deck lands where the list was, not at the top.
  const isOpen = !!id && !!decks?.some((d) => d.id === id);
  const listScroll = useRef(0);
  const wasOpen = useRef(false);
  useEffect(() => {
    if (isOpen) return;
    const save = () => {
      // Opening a deck scrolls to the top; that isn't the list's place.
      if (!new URLSearchParams(window.location.search).has("id")) listScroll.current = window.scrollY;
    };
    window.addEventListener("scroll", save, { passive: true });
    return () => window.removeEventListener("scroll", save);
  }, [isOpen]);
  useLayoutEffect(() => {
    if (!isOpen && wasOpen.current) window.scrollTo({ top: listScroll.current, behavior: "instant" });
    wasOpen.current = isOpen;
  }, [isOpen]);

  function create(leader: CatalogCard, cards: Deck["cards"] = {}) {
    setDialog(null);
    const deck = createDeck(uid, plainTitle(leader.name).slice(0, 40), leader.cardNumber, cards);
    deck.saved.catch(() => showToast({ message: "Your deck didn't save. Check your connection and try again." }));
    router.push(`/decks?id=${deck.id}`);
  }

  if (error || !decks || loading) {
    return (
      <>
        <PageHeader title="Decks" stats={[]} />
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
  if (open) {
    return (
      <div className={WIDTH}>
        <DeckEditor key={open.id} deck={open} decks={decks} />
      </div>
    );
  }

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
    <div className={WIDTH}>
      <PageHeader
        title="Decks"
        stats={decks.length > 0 ? [{ value: String(decks.length), label: decks.length === 1 ? "deck" : "decks" }] : []}
        actions={view === "decks" && decks.length > 0 && !id && newButtons}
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
      ) : (
        <>
          <PillTabs
            label="Decks views"
            value={view}
            options={VIEWS}
            onChange={(next) => router.replace(next === "decks" ? "/decks" : `/decks?view=${next}`)}
            panelId={PANEL_ID}
            className="mb-3 mt-1 max-sm:w-full sm:w-fit"
          />
          <div id={PANEL_ID} role="tabpanel" aria-labelledby={`${PANEL_ID}-${view}`}>
            {view === "matchups" ? (
              <Matchups decks={decks} />
            ) : view === "mulligan" ? (
              <MulliganTest decks={decks} />
            ) : decks.length === 0 ? (
              <EmptyState title="No decks yet" action={newButtons}>
                Pick a leader, then add {DECK_SIZE} cards. You&apos;ll see which ones you own and what the rest cost.
              </EmptyState>
            ) : (
              <DeckList decks={decks} filters={filters} onFilters={setFilters} />
            )}
          </div>
        </>
      )}
      {dialog === "new" && (
        <LeaderPicker title="Pick a leader" onPick={(leader) => create(leader)} onClose={() => setDialog(null)} />
      )}
      {dialog === "import" && <ImportDeck onImport={create} onClose={() => setDialog(null)} />}
    </div>
  );
}
