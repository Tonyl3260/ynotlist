import Link from "next/link";
import { useMemo, useState } from "react";
import { useCollection } from "@/lib/collection-context";
import {
  DECK_SIZE,
  deckCard,
  deckCount,
  deckRows,
  deckVersion,
  donRows,
  saveDeckOrder,
  sortDecks,
  type Deck,
  type DeckSort,
} from "@/lib/decks";
import { cardSearch } from "@/lib/search";
import { useToast } from "@/lib/toast-context";
import { useOwnedCopies } from "@/lib/use-owned-copies";
import { EmptyState } from "../CardGrid";
import { Icon, type IconName } from "../ui/icons";
import { SearchBox } from "../ui/SearchBox";
import { Select } from "../ui/Select";
import { DeckColors } from "./DeckColors";
import { DeleteDeck, RenameDeck } from "./DeckDialogs";
import { DeckPreview } from "./DeckPreview";
import { useDragOrder } from "../use-drag-order";

export interface DeckFilters {
  search: string;
  /** The leader's set. */
  set: string;
  sort: DeckSort;
}
export const NO_DECK_FILTERS: DeckFilters = { search: "", set: "", sort: "custom" };

const SORTS: { value: DeckSort; label: string }[] = [
  { value: "custom", label: "My order" },
  { value: "newest", label: "Newest created" },
  { value: "oldest", label: "Oldest created" },
  { value: "name", label: "Name" },
  { value: "set", label: "Set" },
];

type DeckAction = "preview" | "rename" | "delete";
const ACTIONS: { type: DeckAction; label: string; icon: IconName }[] = [
  { type: "preview", label: "Preview", icon: "eye" },
  { type: "delete", label: "Delete", icon: "trash" },
];

/** Every deck, with search, filters and dragging to rearrange them. */
export function DeckList({
  decks,
  filters,
  onFilters,
}: {
  decks: Deck[];
  filters: DeckFilters;
  onFilters: (filters: DeckFilters) => void;
}) {
  const { uid } = useCollection();
  const { showToast } = useToast();
  const { owned } = useOwnedCopies();
  // By ID, so an open dialog always shows the deck as it is now.
  const [action, setAction] = useState<{ type: DeckAction; deckId: string } | null>(null);
  const closeAction = () => setAction(null);
  const actionDeck = action && decks.find((d) => d.id === action.deckId);

  const setOptions = useMemo(() => {
    const names = new Map<string, string>();
    for (const d of sortDecks(decks, "set")) {
      const leader = deckCard(d.leader);
      if (leader) names.set(leader.set, `${leader.set} ${leader.setName}`);
    }
    return [{ value: "", label: "All sets" }, ...[...names].map(([value, label]) => ({ value, label }))];
  }, [decks]);
  // The last deck of the picked set can be deleted.
  const set = setOptions.some((o) => o.value === filters.set) ? filters.set : "";
  const isFiltered = !!filters.search.trim() || !!set;

  const shown = useMemo(() => {
    const matches = cardSearch(filters.search);
    return sortDecks(decks, filters.sort).filter((d) => {
      const leader = deckCard(d.leader);
      return (!set || leader?.set === set) && matches(d.name, leader?.name, d.leader);
    });
  }, [decks, filters.search, filters.sort, set]);

  // Only the whole list in the user's own order can be rearranged.
  const canMove = filters.sort === "custom" && !isFiltered && shown.length > 1;
  const drag = useDragOrder(shown, canMove, (ids) => {
    saveDeckOrder(uid, decks, ids).catch(() =>
      showToast({ message: "The new order didn't save. Check your connection and try again." })
    );
  });

  return (
    <>
      {decks.length > 1 && (
        <div className="flex flex-wrap gap-2 pt-2">
          <SearchBox
            value={filters.search}
            onChange={(search) => onFilters({ ...filters, search })}
            placeholder="Deck or leader name"
            label="Search decks"
            className="max-sm:basis-full"
          />
          <Select
            label="Set"
            value={set}
            options={setOptions}
            onChange={(next) => onFilters({ ...filters, set: next })}
            className="max-sm:w-auto! max-sm:flex-1 sm:w-52!"
          />
          <Select
            label="Sort"
            value={filters.sort}
            options={SORTS}
            onChange={(sort) => onFilters({ ...filters, sort: sort as DeckSort })}
            align="end"
            className="max-sm:w-auto! max-sm:flex-1 sm:w-48!"
          />
        </div>
      )}

      {shown.length === 0 ? (
        <EmptyState
          title="No decks match"
          action={
            <button
              type="button"
              onClick={() => onFilters({ ...filters, search: "", set: "" })}
              className="btn btn-quiet"
            >
              Clear search and set
            </button>
          }
        >
          Try a different name or set.
        </EmptyState>
      ) : (
        <ul className="grid gap-3 pt-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {shown.map((d) => (
            <li
              key={d.id}
              data-item={d.id}
              style={{ order: drag.orderOf(d.id) }}
              onPointerDown={(e) => drag.startDrag(e, d.id)}
              className={`relative flex flex-col rounded-lg border bg-surface transition-colors duration-150 ${
                canMove ? "select-none" : ""
              } ${
                drag.draggingId === d.id ? "z-20 cursor-grabbing border-line-strong shadow-lg" : "border-line hover:bg-raised"
              }`}
            >
              {canMove && (
                <button
                  type="button"
                  data-grip
                  aria-label={`Move ${d.name}. Drag it, or use the arrow keys.`}
                  title="Drag to rearrange"
                  onKeyDown={(e) => drag.moveWithKeys(e, d.id)}
                  className="absolute right-1 top-1 z-10 flex h-9 w-9 cursor-grab touch-none items-center justify-center rounded-full text-muted hover:text-text touch:h-11 touch:w-11"
                >
                  <Icon name="grip" className="h-4 w-4" />
                </button>
              )}
              <DeckTile
                deck={d}
                owned={owned}
                hasGrip={canMove}
                onAction={(type) => setAction({ type, deckId: d.id })}
              />
            </li>
          ))}
        </ul>
      )}

      {actionDeck && action.type === "preview" && (
        <DeckPreview
          name={actionDeck.name}
          leader={deckVersion(actionDeck, actionDeck.leader)}
          rows={deckRows(actionDeck, owned)}
          don={donRows(actionDeck, owned)}
          onClose={closeAction}
        />
      )}
      {actionDeck && action.type === "rename" && <RenameDeck deck={actionDeck} onClose={closeAction} />}
      {actionDeck && action.type === "delete" && (
        <DeleteDeck deck={actionDeck} onDelete={closeAction} onClose={closeAction} />
      )}
    </>
  );
}

/** Clicking anywhere but the buttons opens the deck. */
function DeckTile({
  deck,
  owned,
  hasGrip,
  onAction,
}: {
  deck: Deck;
  owned: Map<string, number>;
  hasGrip: boolean;
  onAction: (type: DeckAction) => void;
}) {
  const leader = deckVersion(deck, deck.leader);
  const total = deckCount(deck);
  const have = Object.entries(deck.cards).reduce((sum, [n, count]) => sum + Math.min(count, owned.get(n) ?? 0), 0);
  return (
    <>
      <div className="flex flex-1 gap-3 p-2.5">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={leader?.imageUrl}
          alt=""
          draggable={false}
          className="aspect-[5/7] w-20 shrink-0 self-start rounded-md bg-raised object-cover"
        />
        <div className="min-w-0 flex-1 py-0.5">
          <div className={`flex items-start gap-0.5 ${hasGrip ? "pr-7 touch:pr-9" : ""}`}>
            <Link href={`/decks?id=${deck.id}`} draggable={false} className="tile-open block min-w-0">
              <span className="line-clamp-2 text-lg font-bold leading-tight">{deck.name}</span>
            </Link>
            <button
              type="button"
              onClick={() => onAction("rename")}
              aria-label={`Rename ${deck.name}`}
              title="Rename"
              className="btn btn-bare btn-icon relative z-10 -my-1.5 shrink-0 text-muted hover:text-text"
            >
              <Icon name="edit" className="h-4 w-4" />
            </button>
          </div>
          <span className="mt-1 flex items-center gap-1.5 text-sm text-muted">
            <DeckColors card={leader} />
            {deck.leader || "No leader"}
          </span>
          <span className="mt-2 block text-sm font-semibold">
            {total}/{DECK_SIZE} cards
          </span>
          {total > 0 && <span className="block text-sm text-gain">You own {have}</span>}
        </div>
      </div>
      <div className="flex border-t border-line p-1">
        {ACTIONS.map(({ type, label, icon }) => (
          <button
            key={type}
            type="button"
            onClick={() => onAction(type)}
            aria-label={`${label} ${deck.name}`}
            className={`btn btn-bare relative z-10 flex-1 px-1! ${type === "delete" ? "text-loss!" : ""}`}
          >
            <Icon name={icon} className="h-4 w-4" />
            {label}
          </button>
        ))}
      </div>
    </>
  );
}
