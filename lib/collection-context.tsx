"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  addCard,
  addVersionToCompleted,
  chooseVersion,
  deleteCard,
  deleteCardsBatch,
  editCard,
  mergeIntoBase,
  moveCard,
  moveToCompleted,
  reconcileMissingForCompletedCount,
  restoreCardsBatch,
  setCompletedCount,
  setCopiesWanted,
  setExcludedFromPlayset,
  type CardEditInput,
  type CompletedTarget,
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
import type { SortOption } from "./sort";
import { useToast } from "./toast-context";
import { remainingCopies, type Card, type CatalogCard, type NewCardInput } from "./types";
import { useCards } from "./use-cards";

export interface ListFilters {
  search: string;
  rarity: string;
  set: string;
  color: string;
  /** Completed only: just alt art, SP, manga and other special versions. */
  altsOnly: boolean;
}

export const NO_FILTERS: ListFilters = { search: "", rarity: "", set: "", color: "", altsOnly: false };

/** Each page has its own search and filters. */
export type FilterPage = "aa_wishlist" | "playables" | "completed" | "catalog";

export interface CardActions {
  /** Marks copies as owned (moves them to Completed). */
  addCopies: (card: Card, amount: number) => Promise<void>;
  /** Moves copies recorded on Wishlist cards by an older version of the app to Completed. */
  moveGotCopies: (cards: Card[]) => Promise<void>;
  /** Adds owned copies of any version to Completed. `excludeIfNew` applies if none are there yet. */
  addVersion: (version: CatalogCard, amount: number, excludeIfNew: boolean) => Promise<void>;
  /** Changes only how many are wanted, never what's owned. 0 takes a card off its list. */
  setNeeded: (card: Card, needed: number) => Promise<void>;
  setCompletedCount: (card: Card, count: number) => Promise<void>;
  /** Whether a Completed alt's copies count toward the playset. Takes every entry of that version. */
  setExcluded: (entries: Card[], excluded: boolean) => Promise<void>;
  /** Tracks another version in Missing Playables. */
  chooseVersion: (card: Card, to: CatalogCard) => Promise<void>;
  remove: (card: Card) => Promise<void>;
  /** Clears a Completed card's copies right away, with Undo. */
  removeAllCopies: (card: Card) => Promise<void>;
  removeMany: (cards: Card[]) => Promise<void>;
  moveToWishlist: (cards: Card[]) => Promise<void>;
  /** Applies approved Missing Playables merges. */
  mergeMissing: (merges: BaseMerge[]) => Promise<void>;
  create: (input: NewCardInput) => Promise<void>;
  edit: (card: Card, patch: CardEditInput) => Promise<void>;
  addToMissing: (card: CatalogCard, copies: number) => Promise<void>;
  addToWishlist: (card: CatalogCard, copies: number) => Promise<void>;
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
  sort: SortOption;
  setSort: (sort: SortOption) => void;
}

/** Thrown when the add form would put a version on the Wishlist twice. */
export class AlreadyOnWishlistError extends Error {}

const EXCLUDE_ALTS_KEY = "ynotlist:exclude-alts";

function readExcludeAlts(): boolean {
  try {
    return localStorage.getItem(EXCLUDE_ALTS_KEY) === "true";
  } catch {
    return false;
  }
}

const CollectionContext = createContext<CollectionContextValue | undefined>(undefined);

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const nameOf = (card: Card) => card.name || "Card";

export function CollectionProvider({ uid, children }: { uid: string; children: ReactNode }) {
  const { cards, loading, error } = useCards(uid);
  const { showToast } = useToast();
  const [filters, setAllFilters] = useState<CollectionContextValue["filters"]>({});
  const setFilters = useCallback(
    (page: FilterPage, next: ListFilters) => setAllFilters((all) => ({ ...all, [page]: next })),
    []
  );
  const [sort, setSort] = useState<SortOption>("newest");
  const [excludeAlts, setExcludeAltsState] = useState(readExcludeAlts);
  const setExcludeAlts = useCallback((on: boolean) => {
    setExcludeAltsState(on);
    try {
      localStorage.setItem(EXCLUDE_ALTS_KEY, String(on));
    } catch {
      // Storage unavailable (e.g. private browsing): it still applies for this visit.
    }
  }, []);

  // Lets the actions below read current cards without being recreated on
  // every change, so memoized tiles don't all re-render.
  const latest = useRef({ cards, excludeAlts });
  useEffect(() => {
    latest.current = { cards, excludeAlts };
  }, [cards, excludeAlts]);

  const actions = useMemo<CardActions>(() => {
    const addingToWishlist = new Set<CatalogCard>();
    const wishlistEntries = (version: CatalogCard) =>
      latest.current.cards.filter(
        (c) => c.section === "aa_wishlist" && c.status === "active" && resolveCatalogCard(c) === version
      );
    const isOnWishlist = (version: CatalogCard) => wishlistEntries(version).length > 0;

    /** Completed cards that count toward this number's playset, same version first. */
    const countedOf = (card: Card) =>
      card.cardNumber
        ? latest.current.cards
            .filter((c) => c.status === "completed" && c.cardNumber === card.cardNumber && !c.excludeFromPlayset)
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
     * Where copies of one version go: always a single Completed entry. If it's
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
      // A Missing Playables card lowers its own need.
      const missing = isWish ? target.missing : null;
      const undo = await moveToCompleted(uid, card, amount, { ...target, missing });

      const finished = amount >= remainingCopies(card);
      const stillNeeded = missing ? Math.max(0, remainingCopies(missing) - target.playsetChange) : 0;
      showToast({
        message:
          (finished ? `${nameOf(card)} moved to Completed.` : `Added ${plural(amount, "copy", "copies")} to Completed.`) +
          (missing && target.playsetChange > 0
            ? stillNeeded > 0
              ? ` Playset needs ${stillNeeded} more.`
              : " Playset complete."
            : "") +
          (isWish && target.excludeFromPlayset ? " Not counted toward the playset." : ""),
        celebrate: finished,
        actionLabel: "Undo",
        onAction: undo,
      });
    }

    async function moveGotCopies(toMove: Card[]) {
      const undos: (() => Promise<void>)[] = [];
      let copies = 0;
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
        undos.push(await moveToCompleted(uid, card, 0, target));
        copies += card.copiesAcquired;
      }
      showToast({
        message: `Moved ${plural(copies, "copy", "copies")} to Completed.`,
        actionLabel: "Undo",
        onAction: async () => {
          for (const undo of undos.reverse()) await undo();
        },
      });
    }

    async function addVersion(version: CatalogCard, amount: number, excludeIfNew: boolean) {
      const target = completedTarget(
        version.cardNumber,
        (c) => resolveCatalogCard(c) === version,
        amount,
        excludeIfNew
      );
      // No toast: the popout shows the new count.
      await addVersionToCompleted(uid, version, amount, target);
    }

    /** `owned` is every Completed copy that counts toward the playset. */
    async function reconcileMissing(
      card: Card,
      newCount: number,
      canCreate = true
    ): Promise<(() => Promise<void>) | undefined> {
      if (!card.cardNumber) return;
      const existingMissing = findMissing(card.cardNumber);
      // A deck has one leader, so they only go on Missing Playables if the user adds them.
      if (!existingMissing && (!canCreate || isLeaderNumber(card.cardNumber))) return;
      // New entries start on the base printing, whichever version is owned.
      const base = findBasePrinting(card.cardNumber);
      if (!base && !existingMissing && isCatalogNumber(card.cardNumber)) {
        if (newCount < targetCopies(card.cardNumber)) {
          showToast({ message: `${card.cardNumber} has no base version, so it wasn't added to Missing Playables.` });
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
      return reconcileMissingForCompletedCount(
        uid,
        source,
        newCount,
        existingMissing,
        targetCopies(card.cardNumber)
      );
    }

    /** Deletes a card. Returns a function that puts it and Missing Playables back. */
    async function remove(card: Card): Promise<() => Promise<void>> {
      const others = countedOf(card).filter((c) => c.id !== card.id);
      await deleteCard(uid, card.id);
      // Those copies aren't owned anymore, so Missing Playables needs them again.
      const undoMissing =
        card.status === "completed" && !card.excludeFromPlayset
          ? await reconcileMissing(card, sumOwned(others))
          : undefined;
      return async () => {
        await restoreCardsBatch(uid, [card]);
        await undoMissing?.();
      };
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
        // Older entries can have owned copies recorded on them; those go to Completed.
        if (card.copiesAcquired > 0) {
          await moveToCompleted(uid, { ...card, copiesWanted: card.copiesAcquired }, 0, {
            existing: [],
            missing: null,
            playsetChange: 0,
            excludeFromPlayset: false,
          });
        } else await deleteCard(uid, card.id);
        showToast({
          message: `${nameOf(card)} removed from ${card.section === "playables" ? "Missing Playables" : "Wishlist"}.`,
          actionLabel: "Undo",
          onAction: () => restoreCardsBatch(uid, [card]),
        });
      },
      async addToMissing(card, copies) {
        await addCard(uid, {
          section: "playables",
          imageUrl: card.imageUrl,
          copiesWanted: copies,
          name: card.name,
          cardNumber: card.cardNumber,
          productId: card.productId ?? undefined,
          printingKey: card.printingKey,
        });
      },
      async setCompletedCount(card, rawCount) {
        const count = Math.max(0, rawCount);
        if (count === card.copiesAcquired) return;
        const others = countedOf(card).filter((c) => c.id !== card.id);
        await setCompletedCount(uid, card, count);
        if (!card.excludeFromPlayset) await reconcileMissing(card, sumOwned(others) + count);
      },
      async remove(card) {
        await remove(card);
      },
      async removeAllCopies(card) {
        const undo = await remove(card);
        showToast({
          message: `Removed ${plural(card.copiesAcquired, "copy", "copies")} of ${nameOf(card)}.`,
          actionLabel: "Undo",
          onAction: undo,
        });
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
        showToast({
          message: `Missing Playables now tracks ${to.name}.`,
          actionLabel: "Undo",
          onAction: () => restoreCardsBatch(uid, [card]),
        });
      },
      async removeMany(toRemove) {
        const deleted = await deleteCardsBatch(
          uid,
          toRemove.map((c) => c.id)
        );
        showToast({
          message: `Removed ${plural(deleted, "card")} from Missing Playables.`,
          actionLabel: "Undo",
          onAction: () => restoreCardsBatch(uid, toRemove),
        });
      },
      async moveToWishlist(toMove) {
        await Promise.all(toMove.map((c) => moveCard(uid, c.id, "aa_wishlist")));
      },
      async mergeMissing(merges) {
        const saved = await mergeIntoBase(uid, merges);
        const failed = merges.length - saved.length;
        showToast({
          message:
            `Updated ${plural(saved.length, "card")} to the base version.` +
            (failed > 0 ? ` ${failed} didn't save and stayed as they were.` : ""),
          ...(saved.length > 0 && {
            actionLabel: "Undo",
            onAction: () =>
              restoreCardsBatch(
                uid,
                saved.flatMap((m) => m.cards)
              ),
          }),
        });
      },
      async create(input) {
        const version = input.section === "aa_wishlist" ? resolveCatalogCard(input) : null;
        if (version && isOnWishlist(version)) throw new AlreadyOnWishlistError();
        await addCard(uid, input);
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
          return;
        }
        showToast({
          message: `Removed ${card.name} from Wishlist.`,
          actionLabel: "Undo",
          onAction: () => restoreCardsBatch(uid, entries),
        });
      },
      async addToWishlist(card, copies) {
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
      },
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
      sort,
      setSort,
    }),
    [uid, cards, loading, error, actions, filters, setFilters, excludeAlts, setExcludeAlts, sort]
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
