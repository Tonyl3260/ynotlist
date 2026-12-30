"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  addCard,
  addVersionToCompleted,
  addVersionTo,
  moveWantedToIncoming,
  chooseVersion,
  deleteCard,
  restoreCard,
  deleteCardsBatch,
  editCard,
  mergeIntoBase,
  moveOwned,
  moveCard,
  moveToCompleted,
  reconcileMissingForCompletedCount,
  saveOwned,
  setCompletedCount,
  setCopiesWanted,
  setExcludedFromPlayset,
  type CardEditInput,
  type CompletedTarget,
  type PendingWrite,
} from "./cards";
import {
  computeOwnedByCardNumber,
  findBasePrinting,
  isAltVersion,
  isCatalogNumber,
  isLeaderNumber,
  isSameVersion,
  resolveCatalogCard,
  targetCopies,
  type BaseMerge,
} from "./catalog";
import { isPromoOrDonNumber, type HideableBlock } from "./blocks";
import type { NewHolding } from "./portfolio-store";
import type { SortOption } from "./sort";
import { useToast } from "./toast-context";
import { countsTowardPlayset, remainingCopies, type Card, type CatalogCard, type Lot, type OwnedStatus } from "./types";
import { useCards } from "./use-cards";

export interface ListFilters {
  search: string;
  /** Any of these rarities match. */
  rarity: string[];
  /** Any of these sets match. */
  set: string[];
  /** Any of these colors match. */
  color: string[];
  /** Any of these types (archetypes) match. */
  subTypes: string[];
  /** Shows only alt arts (AA, SP, Manga, TR and more). */
  hideBase: boolean;
  /** Shows only alt arts and SRs, in any version. */
  altsAndSr?: boolean;
  /** Leaves out alt arts (AA, SP, Manga, TR and more). Saved filters from before it existed don't have it. */
  hideAlts?: boolean;
  /** Collection and Buylist: only SECs, promos and alt arts (AA, SP, Manga, TR and more). */
  chaseOnly?: boolean;
  /** Leaves out the cards of these blocks. */
  hideBlocks: HideableBlock[];
}

export const NO_FILTERS: ListFilters = { search: "", rarity: [], set: [], color: [], subTypes: [], hideBase: false, hideBlocks: [] };

/** Each page has its own search and filters. */
/** What each owned status is called on the page. */
export const OWNED_PLACES: Record<OwnedStatus, string> = { completed: "Collection", incoming: "Incoming", selling: "Sell" };

export type FilterPage = "aa_wishlist" | "playables" | "completed" | "selling" | "incoming" | "catalog";

export interface CardActions {
  /** Marks copies as owned (moves them to Collection). */
  addCopies: (card: Card, amount: number) => Promise<void>;
  /** Moves copies recorded on Wishlist cards by an older version of the app to Collection. */
  moveGotCopies: (cards: Card[]) => Promise<void>;
  /**
   * Adds owned copies of any version to Collection for the Portfolio, without
   * a toast. `lot` is the copies' details, and `from` the holding they came out
   * of. Everywhere else uses addToOwned.
   */
  addVersion: (
    version: CatalogCard,
    amount: number,
    excludeIfNew: boolean,
    lot?: Lot,
    from?: { id: string; left: NewHolding | null }
  ) => Promise<void>;
  /** Adds copies of any version to Collection, Sell or Incoming, with Undo on the toast. `excludeIfNew` applies if none are there yet. */
  addToOwned: (to: OwnedStatus, version: CatalogCard, copies: number, excludeIfNew: boolean) => Promise<void>;
  /** Saves a Collection card's copies with their Portfolio details. `moveTo` puts copies in another portfolio. */
  saveOwned: (card: Card, copies: number, lots: Lot[], moveTo?: NewHolding) => Promise<void>;
  /** Changes only how many are wanted, never what's owned. 0 takes a card off its list. */
  setNeeded: (card: Card, needed: number) => Promise<void>;
  setCompletedCount: (card: Card, count: number) => Promise<void>;
  /** Moves bought copies off a Buylist or Wishlist card into Incoming, with Undo on the toast. */
  moveToIncoming: (card: Card, copies: number) => Promise<void>;
  /** Moves copies between Collection, Sell and Incoming, with Undo on the toast. */
  moveOwned: (card: Card, copies: number, to: OwnedStatus) => Promise<void>;
  /** Whether a Collection alt's copies count toward the playset. Takes every entry of that version. */
  setExcluded: (entries: Card[], excluded: boolean) => Promise<void>;
  /** Tracks another version in Playset. */
  chooseVersion: (card: Card, to: CatalogCard) => Promise<void>;
  remove: (card: Card) => Promise<void>;
  /** Undoes remove: the card comes back as it was. */
  restore: (card: Card) => Promise<void>;
  removeMany: (cards: Card[]) => Promise<void>;
  moveToWishlist: (cards: Card[]) => Promise<void>;
  /** Applies approved Playset merges. */
  mergeMissing: (merges: BaseMerge[]) => Promise<void>;
  edit: (card: Card, patch: CardEditInput) => Promise<void>;
  addToMissing: (card: CatalogCard, copies: number) => Promise<void>;
  /** Does nothing if this version is already there. */
  addToWishlist: (card: CatalogCard, copies: number) => Promise<void>;
  /** Wants this many more copies, whether or not it's there yet. */
  addMoreToWishlist: (card: CatalogCard, copies: number) => Promise<void>;
  removeFromWishlist: (card: CatalogCard) => Promise<void>;
}

interface CollectionContextValue {
  uid: string;
  cards: Card[];
  loading: boolean;
  error: Error | null;
  actions: CardActions;
  /** Kept here so a page still has its own filters when you come back to it. */
  filters: Partial<Record<FilterPage, ListFilters>>;
  setFilters: (page: FilterPage, filters: ListFilters) => void;
  /** Alts from the Wishlist don't count toward playsets. Applies to copies added while it's on. */
  excludeAlts: boolean;
  setExcludeAlts: (on: boolean) => void;
  /** Discover shows only chase cards. */
  chaseOnly: boolean;
  setChaseOnly: (on: boolean) => void;
  /** Shared by every page but Discover. Never "custom", which is the Wishlist's own: see wishlistMyOrder. */
  sort: SortOption;
  setSort: (sort: SortOption) => void;
  /** Discover's own sort, so picking one there doesn't change the other pages. */
  discoverSort: SortOption;
  setDiscoverSort: (sort: SortOption) => void;
  /** The Wishlist shows the user's own drag order instead of the shared sort. */
  wishlistMyOrder: boolean;
  setWishlistMyOrder: (on: boolean) => void;
}

const EXCLUDE_ALTS_KEY = "ynotlist:exclude-alts";
const CHASE_ONLY_KEY = "ynotlist:chase-only";
const WISHLIST_MY_ORDER_KEY = "ynotlist:wishlist-my-order";

function readSwitch(key: string): boolean {
  try {
    return localStorage.getItem(key) === "true";
  } catch {
    return false;
  }
}

/** An on/off setting that this browser remembers. */
function useSavedSwitch(key: string): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(() => readSwitch(key));
  const save = useCallback(
    (next: boolean) => {
      setOn(next);
      try {
        localStorage.setItem(key, String(next));
      } catch {
        // Storage unavailable (e.g. private browsing): it still applies for this visit.
      }
    },
    [key]
  );
  return [on, save];
}

const CollectionContext = createContext<CollectionContextValue | undefined>(undefined);

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/**
 * Runs one write after another, each once the last one's change shows in the
 * cards. Without it, quick presses of + would all add to the same old count,
 * and copies would be lost. Doesn't wait for the save itself, which never
 * finishes while offline.
 */
function writeQueue(readCards: () => Card[]) {
  let lastTurn: Promise<void> = Promise.resolve();
  return <T extends PendingWrite>(write: () => T): Promise<T> => {
    const turn = lastTurn.then(write);
    lastTurn = turn.then(
      async ({ isShown }) => {
        // A second at most, in case something else changed the card too.
        for (let i = 0; i < 100 && !isShown(readCards()); i++) await new Promise((r) => setTimeout(r, 10));
      },
      () => {}
    );
    return turn;
  };
}

export function CollectionProvider({ uid, children }: { uid: string; children: ReactNode }) {
  const { cards, loading, error } = useCards(uid);
  const { showToast } = useToast();
  const [filters, setAllFilters] = useState<CollectionContextValue["filters"]>({});
  const setFilters = useCallback(
    (page: FilterPage, next: ListFilters) => setAllFilters((all) => ({ ...all, [page]: next })),
    []
  );
  const [sort, setSort] = useState<SortOption>("newest");
  const [discoverSort, setDiscoverSort] = useState<SortOption>("newest");
  const [excludeAlts, setExcludeAlts] = useSavedSwitch(EXCLUDE_ALTS_KEY);
  const [chaseOnly, setChaseOnly] = useSavedSwitch(CHASE_ONLY_KEY);
  const [wishlistMyOrder, setWishlistMyOrder] = useSavedSwitch(WISHLIST_MY_ORDER_KEY);

  // Lets the actions below read current cards without being recreated on
  // every change, so memoized tiles don't all re-render.
  const latest = useRef({ cards, excludeAlts });
  useEffect(() => {
    latest.current = { cards, excludeAlts };
  }, [cards, excludeAlts]);

  const actions = useMemo<CardActions>(() => {
    const addingToWishlist = new Set<CatalogCard>();
    const inTurn = writeQueue(() => latest.current.cards);
    const wishlistEntries = (version: CatalogCard) =>
      latest.current.cards.filter(
        (c) => c.section === "aa_wishlist" && c.status === "active" && resolveCatalogCard(c) === version
      );
    const isOnWishlist = (version: CatalogCard) => wishlistEntries(version).length > 0;

    /** Collection, Incoming and Sell cards that count toward this number's playset, same version first. */
    const countedOf = (card: Card) =>
      card.cardNumber
        ? latest.current.cards
            .filter((c) => countsTowardPlayset(c.status) && c.cardNumber === card.cardNumber && !c.excludeFromPlayset)
            .sort((a, b) => Number(isSameVersion(b, card)) - Number(isSameVersion(a, card)))
        : [];
    const sumOwned = (list: Card[]) => list.reduce((sum, c) => sum + c.copiesAcquired, 0);
    const findMissing = (cardNumber: string | undefined) =>
      (cardNumber &&
        latest.current.cards.find(
          (c) => c.section === "playables" && c.status === "active" && c.cardNumber === cardNumber
        )) ||
      null;

    /**
     * Where copies of one version go: always a single Collection entry. If it's
     * already there, its own "Exclude from playset" setting is used.
     */
    function completedTarget(
      cardNumber: string | undefined,
      isVersion: (c: Card) => boolean,
      amount: number,
      excludeIfNew: boolean
    ): CompletedTarget {
      const existing = cardNumber
        ? latest.current.cards.filter(
            (c) => c.status === "completed" && c.cardNumber === cardNumber && isVersion(c)
          )
        : [];
      const excludeFromPlayset = existing.length > 0 ? !!existing[0].excludeFromPlayset : excludeIfNew;
      const countedBefore = sumOwned(existing.filter((c) => !c.excludeFromPlayset));
      const countedAfter = excludeFromPlayset ? 0 : sumOwned(existing) + amount;
      return {
        existing,
        missing: findMissing(cardNumber),
        playsetChange: countedAfter - countedBefore,
        excludeFromPlayset,
      };
    }

    async function addCopies(card: Card, amount: number) {
      const isWish = card.section !== "playables";
      const target = completedTarget(
        card.cardNumber,
        (c) => isSameVersion(c, card),
        amount,
        isWish && latest.current.excludeAlts && isAltVersion(card)
      );
      // A Playset card lowers its own need.
      const missing = isWish ? target.missing : null;
      await moveToCompleted(uid, card, amount, { ...target, missing });
    }

    async function moveGotCopies(toMove: Card[]) {
      // One at a time, so two cards of the same version end up in one entry.
      for (const card of toMove) {
        const target = completedTarget(
          card.cardNumber,
          (c) => isSameVersion(c, card),
          card.copiesAcquired,
          latest.current.excludeAlts && isAltVersion(card)
        );
        // An import may have counted these copies already, so only lower the
        // need as far as what's owned calls for.
        if (target.missing && target.playsetChange > 0) {
          const owned = computeOwnedByCardNumber(latest.current.cards).get(card.cardNumber!) ?? 0;
          const shouldNeed = Math.max(0, targetCopies(card.cardNumber) - owned);
          target.playsetChange = Math.max(0, remainingCopies(target.missing) - shouldNeed);
        }
        await moveToCompleted(uid, card, 0, target);
      }
    }

    const addVersion: CardActions["addVersion"] = async (version, amount, excludeIfNew, lot, from) => {
      const target = completedTarget(
        version.cardNumber,
        (c) => resolveCatalogCard(c) === version,
        amount,
        excludeIfNew
      );
      await addVersionToCompleted(uid, version, amount, target, lot, from, wishlistEntries(version)[0] ?? null).saved;
    };

    const addToWishlist: CardActions["addToWishlist"] = async (card, copies) => {
      // The second check stops a double click from adding it twice.
      if (isOnWishlist(card) || addingToWishlist.has(card)) return;
      addingToWishlist.add(card);
      try {
        await addCard(uid, {
          section: "aa_wishlist",
          imageUrl: card.imageUrl,
          copiesWanted: copies,
          name: card.name,
          cardNumber: card.cardNumber,
          productId: card.productId ?? undefined,
          printingKey: card.printingKey,
        });
      } finally {
        addingToWishlist.delete(card);
      }
    };

    const addToMissing: CardActions["addToMissing"] = async (card, copies) => {
      await addCard(uid, {
        section: "playables",
        imageUrl: card.imageUrl,
        copiesWanted: copies,
        name: card.name,
        cardNumber: card.cardNumber,
        productId: card.productId ?? undefined,
        printingKey: card.printingKey,
      });
    };

    /** `owned` is every Collection copy that counts toward the playset. */
    async function reconcileMissing(
      card: Card,
      newCount: number,
      canCreate = true
    ): Promise<void> {
      if (!card.cardNumber) return;
      const existingMissing = findMissing(card.cardNumber);
      // A deck has one leader, and promos and DON!! cards have no base version, so they only go on Playset if the user adds them.
      const isLeftOut = isLeaderNumber(card.cardNumber) || isPromoOrDonNumber(card.cardNumber);
      if (!existingMissing && (!canCreate || isLeftOut)) return;
      // New entries start on the base printing, whichever version is owned.
      const base = findBasePrinting(card.cardNumber);
      if (!base && !existingMissing && isCatalogNumber(card.cardNumber)) {
        if (newCount < targetCopies(card.cardNumber)) {
          showToast({ message: `${card.cardNumber} has no base version, so it wasn't added to your Playset list.` });
        }
        return;
      }
      const source = base
        ? {
            name: base.name,
            cardNumber: base.cardNumber,
            imageUrl: base.imageUrl,
            productId: base.productId ?? undefined,
            printingKey: base.printingKey,
          }
        : card;
      await reconcileMissingForCompletedCount(
        uid,
        source,
        newCount,
        existingMissing,
        targetCopies(card.cardNumber)
      );
    }

    return {
      addCopies,
      addVersion,
      moveGotCopies,
      async setNeeded(card, needed) {
        if (needed > 0) {
          await setCopiesWanted(uid, card, card.copiesAcquired + needed);
          return;
        }
        // Older entries can have owned copies recorded on them; those go to Collection.
        if (card.copiesAcquired > 0) {
          await moveToCompleted(uid, { ...card, copiesWanted: card.copiesAcquired }, 0, {
            existing: [],
            missing: null,
            playsetChange: 0,
            excludeFromPlayset: false,
          });
        } else await deleteCard(uid, card.id);
      },
      addToMissing,
      async addMoreToWishlist(card, copies) {
        const [entry] = wishlistEntries(card);
        const needed = (entry ? remainingCopies(entry) : 0) + copies;
        // Before saving, which doesn't finish while offline.
        showToast({
          message: `Added ${copies} ${copies === 1 ? "copy" : "copies"} of ${card.name} to your Wishlist. You want ${needed} now.`,
        });
        if (entry) await setCopiesWanted(uid, entry, entry.copiesAcquired + needed);
        else await addToWishlist(card, copies);
      },
      async setCompletedCount(card, rawCount) {
        const count = Math.max(0, rawCount);
        if (count === card.copiesAcquired) return;
        const others = countedOf(card).filter((c) => c.id !== card.id);
        await setCompletedCount(uid, card, count);
        if (countsTowardPlayset(card.status) && !card.excludeFromPlayset) await reconcileMissing(card, sumOwned(others) + count);
      },
      async saveOwned(card, copies, lots, moveTo) {
        const others = countedOf(card).filter((c) => c.id !== card.id);
        await saveOwned(uid, card, copies, lots, moveTo);
        if (copies !== card.copiesAcquired && !card.excludeFromPlayset) {
          await reconcileMissing(card, sumOwned(others) + copies);
        }
      },
      async addToOwned(to, version, copies, excludeIfNew) {
        const isVersion = (c: Card) => resolveCatalogCard(c) === version;
        const wishlistEntry = () => wishlistEntries(version)[0] ?? null;
        let saved: Promise<void>;
        let undo: () => Promise<void>;
        if (to === "completed") {
          const added = await inTurn(() => {
            const target = completedTarget(version.cardNumber, isVersion, copies, excludeIfNew);
            return addVersionToCompleted(uid, version, copies, target, undefined, undefined, wishlistEntry());
          });
          saved = added.saved;
          undo = async () => (await inTurn(() => added.undo(latest.current.cards))).saved;
        } else {
          const existing = latest.current.cards.filter((c) => c.status === to && isVersion(c));
          const wishlist = to === "incoming" ? wishlistEntry() : null;
          ({ saved, undo } = addVersionTo(uid, to, version, copies, existing, excludeIfNew, wishlist));
        }
        const place = OWNED_PLACES[to];
        const failed = (message: string) => () => showToast({ message: `${message} Check your connection and try again.` });
        // Before it's saved, which doesn't finish while offline.
        showToast({
          message: `Added ${copies} ${copies === 1 ? "copy" : "copies"} of ${version.name} to ${place}.`,
          action: {
            label: "Undo",
            onAction: () => void undo().catch(failed(`${version.name} couldn't be taken out of ${place}.`)),
          },
        });
        await saved.catch(failed(`${version.name} wasn't added to ${place}.`));
      },
      async moveToIncoming(card, amount) {
        const copies = Math.max(1, Math.min(amount, remainingCopies(card)));
        const existing = card.cardNumber
          ? latest.current.cards.filter(
              (c) => c.status === "incoming" && c.cardNumber === card.cardNumber && isSameVersion(c, card)
            )
          : [];
        const exclude = card.section !== "playables" && latest.current.excludeAlts && isAltVersion(card);
        const { saved, undo } = moveWantedToIncoming(uid, card, copies, existing, exclude);
        // A Playset card lowers its own need; a Wishlist card's copies fill the Playset entry.
        const counted = card.section !== "playables" && !(existing[0] ?? { excludeFromPlayset: exclude }).excludeFromPlayset;
        const before = sumOwned(countedOf(card));
        const syncPlayset = (owned: number) => (counted ? reconcileMissing(card, owned, false) : Promise.resolve());
        const name = card.name || "Untitled card";
        const failed = (message: string) => () => showToast({ message: `${message} Check your connection and try again.` });
        // Before it's saved, which doesn't finish while offline.
        showToast({
          message: `Moved ${copies} ${copies === 1 ? "copy" : "copies"} of ${name} to Incoming.`,
          action: {
            label: "Undo",
            onAction: () =>
              void undo()
                .then(() => syncPlayset(before))
                .catch(failed(`${name} couldn't be moved back.`)),
          },
        });
        await saved.then(() => syncPlayset(before + copies)).catch(failed(`${name} wasn't moved.`));
      },
      async moveOwned(card, amount, to) {
        const copies = Math.min(amount, card.copiesAcquired);
        const existing = latest.current.cards.find(
          (c) => c.status === to && c.cardNumber === card.cardNumber && isSameVersion(c, card)
        );
        // An entry that's already where they're going keeps its own setting.
        const counts = !(existing || card).excludeFromPlayset;
        const before = sumOwned(countedOf(card));
        // Copies in Collection, Incoming and Sell all fill a playset, so moving them changes nothing unless one is excluded.
        const change = (countsTowardPlayset(to) ? copies : 0) - (countsTowardPlayset(card.status) ? copies : 0);
        const after = before + (counts ? change : 0);
        // Changes a need that's already on Playset, but never puts a new one there.
        const syncPlayset = (owned: number) => (counts ? reconcileMissing(card, owned, false) : Promise.resolve());

        const { saved, undo } = moveOwned(uid, card, copies, to, existing);
        const name = card.name || "Untitled card";
        const place = OWNED_PLACES[to];
        const failed = (message: string) => () => showToast({ message: `${message} Check your connection and try again.` });
        // Before it's saved, which doesn't finish while offline.
        showToast({
          message: `Moved ${copies} ${copies === 1 ? "copy" : "copies"} of ${name} to ${place}.`,
          action: {
            label: "Undo",
            onAction: () =>
              void undo()
                .then(() => syncPlayset(before))
                .catch(failed(`${name} couldn't be moved back.`)),
          },
        });
        await saved.then(() => syncPlayset(after)).catch(failed(`${name} wasn't moved.`));
      },
      async remove(card) {
        const others = countedOf(card).filter((c) => c.id !== card.id);
        await deleteCard(uid, card.id);
        // Those copies aren't owned anymore, so Playset needs them again.
        if (countsTowardPlayset(card.status) && !card.excludeFromPlayset) await reconcileMissing(card, sumOwned(others));
      },
      async restore(card) {
        const others = countedOf(card).filter((c) => c.id !== card.id);
        await restoreCard(uid, card);
        if (countsTowardPlayset(card.status) && !card.excludeFromPlayset) {
          await reconcileMissing(card, sumOwned(others) + card.copiesAcquired);
        }
      },
      async setExcluded(entries, excluded) {
        const [card] = entries;
        const others = sumOwned(countedOf(card).filter((c) => !entries.some((e) => e.id === c.id)));
        await Promise.all(entries.map((c) => setExcludedFromPlayset(uid, c, excluded)));
        // An alt on its own isn't a playset in progress, so it doesn't start one.
        await reconcileMissing(card, others + (excluded ? 0 : sumOwned(entries)), excluded && others > 0);
      },
      async chooseVersion(card, to) {
        await chooseVersion(uid, card, to, to === findBasePrinting(card.cardNumber));
      },
      async removeMany(toRemove) {
        const deleted = await deleteCardsBatch(
          uid,
          toRemove.map((c) => c.id)
        );
        const failed = toRemove.length - deleted;
        if (failed > 0) showToast({ message: `${plural(failed, "card")} couldn't be removed. Please try again.` });
      },
      async moveToWishlist(toMove) {
        await Promise.all(toMove.map((c) => moveCard(uid, c.id, "aa_wishlist")));
      },
      async mergeMissing(merges) {
        const saved = await mergeIntoBase(uid, merges);
        const failed = merges.length - saved.length;
        if (failed > 0) showToast({ message: `${plural(failed, "card")} didn't save and stayed as they were.` });
      },
      edit: (card, patch) => editCard(uid, card, patch),
      async removeFromWishlist(card) {
        const entries = wishlistEntries(card);
        if (entries.length === 0) return;
        const deleted = await deleteCardsBatch(
          uid,
          entries.map((c) => c.id)
        );
        if (deleted === 0) {
          showToast({ message: `Couldn't remove ${card.name}. Please try again.` });
        }
      },
      addToWishlist,
    };
  }, [uid, showToast]);

  const value = useMemo(
    () => ({
      uid,
      cards,
      loading,
      error,
      actions,
      filters,
      setFilters,
      excludeAlts,
      setExcludeAlts,
      chaseOnly,
      setChaseOnly,
      sort,
      setSort,
      discoverSort,
      setDiscoverSort,
      wishlistMyOrder,
      setWishlistMyOrder,
    }),
    [uid, cards, loading, error, actions, filters, setFilters, excludeAlts, setExcludeAlts, chaseOnly, setChaseOnly, sort, discoverSort, wishlistMyOrder, setWishlistMyOrder]
  );

  return <CollectionContext.Provider value={value}>{children}</CollectionContext.Provider>;
}

/** One page's own search and filters. */
export function usePageFilters(page: FilterPage): [ListFilters, (filters: ListFilters) => void] {
  const { filters, setFilters } = useCollection();
  const setPageFilters = useCallback((next: ListFilters) => setFilters(page, next), [page, setFilters]);
  return [filters[page] ?? NO_FILTERS, setPageFilters];
}

export function useCollection(): CollectionContextValue {
  const ctx = useContext(CollectionContext);
  if (!ctx) throw new Error("useCollection must be used within CollectionProvider");
  return ctx;
}
