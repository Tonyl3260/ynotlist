import Link from "next/link";
import { useMemo, useState } from "react";
import { useCollection } from "@/lib/collection-context";
import {
  DECK_SIZE,
  deckCard,
  deckRows,
  deckVersion,
  donRows,
  saveDeckOrder,
  sortDecks,
  type Deck,
} from "@/lib/decks";
import { cardSearch } from "@/lib/search";
import { useToast } from "@/lib/toast-context";
import { useOwnedCopies } from "@/lib/use-owned-copies";
import { EmptyState } from "../CardGrid";
import { Icon, type IconName } from "../ui/icons";
import { SearchBox } from "../ui/SearchBox";
import { Select } from "../ui/Select";
import { formatMoney } from "@/lib/tcgplayer";
import { DeckMeter, LeaderBanner, leaderName } from "./DeckArt";
import { DeckColors } from "./DeckColors";
import { RenameDeck, useDeleteDeck } from "./DeckDialogs";
import { DeckPreview } from "./DeckPreview";
import { useDragOrder } from "../use-drag-order";

export interface DeckFilters {
  search: string;
  /** The leader's set. */
  set: string;
}
export const NO_DECK_FILTERS: DeckFilters = { search: "", set: "" };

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
  const deleteWithUndo = useDeleteDeck();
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
    // Always the user's own order, which they set by dragging.
    return sortDecks(decks, "custom").filter((d) => {
      const leader = deckCard(d.leader);
      return (!set || leader?.set === set) && matches(d.name, leader?.name, d.leader);
    });
  }, [decks, filters.search, set]);

  // Only the whole list can be rearranged, not a search or one set.
  const canMove = !isFiltered && shown.length > 1;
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
            className="max-sm:w-auto! max-sm:flex-1 sm:w-56!"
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
              className={`group relative flex flex-col rounded-lg border bg-surface transition-[border-color,box-shadow] duration-(--duration-press) ${
                canMove ? "select-none" : ""
              } ${
                drag.draggingId === d.id
                  ? "z-20 cursor-grabbing border-line-strong shadow-lift"
                  : "border-line hover:border-line-strong"
              }`}
            >
              {canMove && (
                <button
                  type="button"
                  data-grip
                  aria-label={`Move ${d.name}. Drag it, or use the arrow keys.`}
                  title="Drag to rearrange"
                  onKeyDown={(e) => drag.moveWithKeys(e, d.id)}
                  className="absolute right-1.5 top-2 z-10 flex h-8 w-8 cursor-grab touch-none items-center justify-center rounded-full bg-ink/55 text-text/80 backdrop-blur-sm hover:text-text touch:h-11 touch:w-11"
                >
                  <Icon name="grip" className="h-4 w-4" />
                </button>
              )}
              <DeckTile
                deck={d}
                owned={owned}
                onAction={(type) =>
                  type === "delete"
                    ? deleteWithUndo(d, document.querySelector(`[data-item="${d.id}"]`))
                    : setAction({ type, deckId: d.id })
                }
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
    </>
  );
}

/** Clicking anywhere but the buttons opens the deck. */
function DeckTile({
  deck,
  owned,
  onAction,
}: {
  deck: Deck;
  owned: Map<string, number>;
  onAction: (type: DeckAction) => void;
}) {
  const leader = deckVersion(deck, deck.leader);
  const rows = useMemo(() => deckRows(deck, owned), [deck, owned]);
  const total = rows.reduce((sum, r) => sum + r.count, 0);
  const have = rows.reduce((sum, r) => sum + r.owned, 0);
  const ownsLeader = !deck.leader || (owned.get(deck.leader) ?? 0) > 0;
  const don = useMemo(() => donRows(deck, owned), [deck, owned]);
  const toFinish =
    [...rows, ...don].reduce((sum, r) => sum + (r.card.marketPrice ?? 0) * (r.count - r.owned), 0) +
    (ownsLeader ? 0 : (deckCard(deck.leader)?.marketPrice ?? 0));
  const isDone = total === DECK_SIZE;

  return (
    <>
      <LeaderBanner
        card={leader}
        className="h-24 rounded-t-[inherit] [&>img]:transition-transform [&>img]:duration-(--duration-move) [&>img]:ease-out group-hover:[&>img]:scale-[1.42]"
      />
      <div className="flex flex-1 flex-col px-3 pb-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={leader?.imageUrl}
          alt=""
          draggable={false}
          className="absolute left-3 top-13 aspect-[5/7] w-14 rounded-md bg-raised object-cover shadow-card ring-1 ring-white/10"
        />
        <div className="-mt-3 flex min-h-11 items-end gap-0.5 pl-17">
          <Link href={`/decks?id=${deck.id}`} draggable={false} className="tile-open block min-w-0">
            <span className="line-clamp-2 text-lg font-black leading-tight">{deck.name}</span>
          </Link>
          <button
            type="button"
            onClick={() => onAction("rename")}
            aria-label={`Rename ${deck.name}`}
            title="Rename"
            className="btn btn-bare btn-icon relative z-10 -mb-1.5 shrink-0 text-muted hover:text-text"
          >
            <Icon name="edit" className="h-4 w-4" />
          </button>
        </div>
        <span className="mt-1.5 flex min-w-0 items-center gap-1.5 pl-17 text-sm text-muted">
          <DeckColors card={leader} />
          <span className="truncate">
            {leader ? `${leaderName(leader)} · ${deck.leader}` : "No leader"}
          </span>
        </span>

        <div className="mt-auto pt-4">
          <div className="flex items-baseline justify-between gap-2 text-sm">
            <span className={`font-bold ${isDone ? "text-gain" : ""}`}>
              {isDone && <Icon name="done" className="-mt-0.5 mr-1 inline h-3.5 w-3.5" />}
              {total}/{DECK_SIZE}
              <span className="font-normal text-muted"> cards</span>
            </span>
            {total > 0 && (
              <span className="truncate text-xs text-muted">
                <span className="font-semibold text-gain">Own {have}</span>
                {toFinish > 0 && <> · {formatMoney(toFinish)} to finish</>}
              </span>
            )}
          </div>
          <DeckMeter total={total} owned={have} className="mt-1.5" />
        </div>
      </div>
      {/* Delete sits apart, in red, so it isn't hit for Preview. */}
      <div className="flex gap-2 border-t border-line p-1">
        {ACTIONS.map(({ type, label, icon }) => (
          <button
            key={type}
            type="button"
            onClick={() => onAction(type)}
            aria-label={`${label} ${deck.name}`}
            className={`btn relative z-10 min-h-8! px-3! text-xs! touch:min-h-11! ${
              type === "delete" ? "btn-danger-quiet" : "btn-bare flex-1"
            }`}
          >
            <Icon name={icon} className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
      </div>
    </>
  );
}
