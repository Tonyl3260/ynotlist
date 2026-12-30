import {
  addDoc,
  collection,
  deleteDoc,
  deleteField,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type Unsubscribe,
  type WriteBatch,
} from "firebase/firestore";
import { db } from "./firebase";
import type { BaseMerge } from "./catalog";
import { lotsOf, lotsWithin, splitLots } from "./lots";
import { holdingData, holdingDoc, newHoldingDoc, type NewHolding } from "./portfolio-store";
import {
  remainingCopies,
  type Card,
  type CatalogCard,
  type Lot,
  type NewCardInput,
  type OwnedStatus,
  type Section,
} from "./types";

function cardsCollection(uid: string) {
  return collection(db, "users", uid, "cards");
}

function cardDoc(uid: string, cardId: string) {
  return doc(db, "users", uid, "cards", cardId);
}

/** Firestore rejects undefined field values, so drop any key set to undefined. */
function pruneUndefined<T extends Record<string, unknown>>(obj: T): Partial<T> {
  const result: Partial<T> = {};
  for (const key of Object.keys(obj) as (keyof T)[]) {
    if (obj[key] !== undefined) result[key] = obj[key];
  }
  return result;
}

function buildCardData(input: NewCardInput) {
  return pruneUndefined({
    section: input.section,
    status: input.addAsCompleted ? ("completed" as const) : ("active" as const),
    imageBase64: input.imageBase64,
    imageMimeType: input.imageMimeType,
    imageUrl: input.imageUrl,
    name: input.name,
    cardNumber: input.cardNumber,
    productId: input.productId,
    printingKey: input.printingKey,
    notes: input.notes,
    copiesWanted: input.copiesWanted,
    copiesAcquired: input.addAsCompleted ? input.copiesWanted : 0,
    source: input.source,
    completedAt: input.addAsCompleted ? serverTimestamp() : undefined,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

// Firestore caps a single batch at 500 operations.
const FIRESTORE_BATCH_LIMIT = 500;

function chunk<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) chunks.push(items.slice(i, i + size));
  return chunks;
}

export function subscribeToCards(
  uid: string,
  onChange: (cards: Card[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const q = query(cardsCollection(uid), orderBy("createdAt", "desc"));
  // Unchanged cards keep the same object between updates, so memoized tiles
  // only re-render for the cards that actually changed.
  const byId = new Map<string, Card>();
  return onSnapshot(
    q,
    (snapshot) => {
      for (const { type, doc: d } of snapshot.docChanges()) {
        if (type === "removed") byId.delete(d.id);
        else byId.set(d.id, { id: d.id, ...d.data() } as Card);
      }
      onChange(snapshot.docs.map((d) => byId.get(d.id)!));
    },
    (err) => onError?.(err)
  );
}

export async function addCard(uid: string, input: NewCardInput): Promise<string> {
  const ref = await addDoc(cardsCollection(uid), buildCardData(input));
  return ref.id;
}

/**
 * Adds many cards in Firestore write batches (one round trip per 500,
 * instead of one per card) — used by Sync's final write step. Batches run
 * in parallel and are independent: a failed batch doesn't block the
 * others, so `onProgress` (cumulative cards added so far) can still move
 * even if one chunk fails.
 */
export async function addCardsBatch(
  uid: string,
  inputs: NewCardInput[],
  onProgress?: (addedSoFar: number) => void
): Promise<number> {
  let added = 0;
  await Promise.all(
    chunk(inputs, FIRESTORE_BATCH_LIMIT).map(async (group) => {
      const batch = writeBatch(db);
      for (const input of group) {
        batch.set(doc(cardsCollection(uid)), buildCardData(input));
      }
      try {
        await batch.commit();
        added += group.length;
        onProgress?.(added);
      } catch {
        // Skip this chunk and keep going — one bad batch shouldn't block the rest.
      }
    })
  );
  return added;
}

/**
 * Deletes many cards in Firestore write batches (one round trip per 500,
 * instead of one per card) — used by "Clear sets".
 */
export async function deleteCardsBatch(uid: string, cardIds: string[]): Promise<number> {
  let deleted = 0;
  await Promise.all(
    chunk(cardIds, FIRESTORE_BATCH_LIMIT).map(async (group) => {
      const batch = writeBatch(db);
      for (const id of group) batch.delete(cardDoc(uid, id));
      try {
        await batch.commit();
        deleted += group.length;
      } catch {
        // Skip this chunk and keep going — one bad batch shouldn't block the rest.
      }
    })
  );
  return deleted;
}

/**
 * Saves the user's own order for a list of cards, as every card's ID. Only
 * changes the ones that moved, in batches of up to 500. Fails if any batch does.
 */
export async function saveCardOrder(uid: string, cards: Pick<Card, "id" | "position">[], ids: string[]): Promise<void> {
  const moved = cards.filter(({ id, position }) => ids.indexOf(id) !== position);
  await Promise.all(
    chunk(moved, FIRESTORE_BATCH_LIMIT).map(async (group) => {
      const batch = writeBatch(db);
      for (const { id } of group) batch.update(cardDoc(uid, id), { position: ids.indexOf(id) });
      await batch.commit();
    })
  );
}

export interface PrintingUpdate {
  cardId: string;
  productId?: number;
  printingKey: string;
  /** Set only when the card moves to a different printing. */
  name?: string;
  imageUrl?: string;
}

/**
 * Saves the printings approved in "Review printings". Only touches printing
 * fields: owned/wanted counts, notes, section and status are left alone.
 */
export async function updatePrintingsBatch(uid: string, updates: PrintingUpdate[]): Promise<number> {
  let updated = 0;
  await Promise.all(
    chunk(updates, FIRESTORE_BATCH_LIMIT).map(async (group) => {
      const batch = writeBatch(db);
      for (const { cardId, ...fields } of group) {
        batch.update(cardDoc(uid, cardId), pruneUndefined({ ...fields, updatedAt: serverTimestamp() }));
      }
      try {
        await batch.commit();
        updated += group.length;
      } catch {
        // Skip this chunk and keep going — the caller reports the shortfall.
      }
    })
  );
  return updated;
}

/**
 * Applies approved Playset merges (planBaseMerges): one entry per
 * number becomes the base printing and the rest are deleted. Each number is
 * one all-or-nothing write. Returns the merges that were saved.
 */
export async function mergeIntoBase(uid: string, merges: BaseMerge[]): Promise<BaseMerge[]> {
  const results = await Promise.all(
    merges.map(async (merge) => {
      const { base, cards, keep, copiesWanted, copiesAcquired, notes } = merge;
      const batch = writeBatch(db);
      for (const card of cards) {
        if (card.id !== keep?.id) batch.delete(cardDoc(uid, card.id));
      }
      if (keep) {
        const isDone = copiesAcquired >= copiesWanted;
        batch.update(cardDoc(uid, keep.id), {
          name: base.name,
          imageUrl: base.imageUrl,
          imageBase64: deleteField(),
          imageMimeType: deleteField(),
          cardImageId: deleteField(),
          productId: base.productId ?? deleteField(),
          printingKey: base.printingKey,
          copiesWanted,
          copiesAcquired,
          notes: notes || deleteField(),
          updatedAt: serverTimestamp(),
          ...(isDone ? { status: "completed", completedAt: serverTimestamp() } : {}),
        });
      }
      try {
        await batch.commit();
        return merge;
      } catch {
        // Leave this number as it was — the caller reports the shortfall.
        return null;
      }
    })
  );
  return results.filter((m): m is BaseMerge => m !== null);
}

export interface CardEditInput {
  section?: Section;
  name?: string;
  cardNumber?: string;
  notes?: string;
  copiesWanted?: number;
}

/**
 * Edits a card's fields. If copiesWanted is part of the patch, it's clamped
 * so remaining (copiesWanted - copiesAcquired) never drops below 1 — only
 * "Got one" is allowed to bring remaining to 0.
 */
export async function editCard(
  uid: string,
  card: Card,
  patch: CardEditInput
): Promise<void> {
  const copiesWanted =
    patch.copiesWanted !== undefined
      ? Math.max(card.copiesAcquired + 1, patch.copiesWanted)
      : undefined;
  await updateDoc(
    cardDoc(uid, card.id),
    pruneUndefined({
      ...patch,
      copiesWanted,
      // A new number means a different card, so its old printing no longer applies.
      ...(patch.cardNumber !== undefined && patch.cardNumber !== (card.cardNumber ?? "")
        ? { productId: deleteField(), printingKey: deleteField(), cardImageId: deleteField(), chosenVersion: deleteField() }
        : {}),
      updatedAt: serverTimestamp(),
    })
  );
}

export async function deleteCard(uid: string, cardId: string): Promise<void> {
  await deleteDoc(cardDoc(uid, cardId));
}

/** Everything saved for a card. */
function savedData(card: Card) {
  const data: Record<string, unknown> = pruneUndefined({ ...card });
  delete data.id;
  // Null for a moment after saving, until the server sets it.
  return { ...data, createdAt: card.createdAt ?? serverTimestamp() };
}

/** Puts a deleted card back exactly as it was, with the same ID, for Undo. */
export async function restoreCard(uid: string, card: Card): Promise<void> {
  await setDoc(cardDoc(uid, card.id), savedData(card));
}

/**
 * Moves copies between Collection, Sell and Incoming in one write, with their Portfolio
 * details. `existing` is the same version where they're going, if it's there.
 * `undo` puts both back exactly as they were.
 */
export function moveOwned(
  uid: string,
  card: Card,
  copies: number,
  to: OwnedStatus,
  existing: Card | undefined
): { saved: Promise<void>; undo: () => Promise<void> } {
  const left = card.copiesAcquired - copies;
  const { kept, moved } = splitLots(card, copies);
  const batch = writeBatch(db);
  const source = cardDoc(uid, card.id);
  const added = !existing && left > 0 ? doc(cardsCollection(uid)) : null;

  if (existing) {
    const total = existing.copiesAcquired + copies;
    const lots = [...lotsOf(existing), ...moved];
    batch.update(cardDoc(uid, existing.id), {
      copiesWanted: total,
      copiesAcquired: total,
      ...(lots.length > 0 ? { lots } : {}),
      ...(!existing.notes && card.notes ? { notes: card.notes } : {}),
      updatedAt: serverTimestamp(),
    });
  } else {
    const changes = {
      status: to,
      copiesWanted: copies,
      copiesAcquired: copies,
      updatedAt: serverTimestamp(),
    };
    if (added) batch.set(added, { ...savedData({ ...card, lots: moved.length > 0 ? moved : undefined }), ...changes });
    else batch.update(source, changes);
  }
  if (left > 0) {
    batch.update(source, {
      copiesWanted: left,
      copiesAcquired: left,
      ...(card.lots ? { lots: kept } : {}),
      updatedAt: serverTimestamp(),
    });
  } else if (existing) batch.delete(source);

  return {
    saved: batch.commit(),
    async undo() {
      const back = writeBatch(db);
      back.set(source, savedData(card));
      if (existing) back.set(cardDoc(uid, existing.id), savedData(existing));
      if (added) back.delete(added);
      await back.commit();
    },
  };
}

export async function moveCard(uid: string, cardId: string, section: Section): Promise<void> {
  await updateDoc(cardDoc(uid, cardId), { section, updatedAt: serverTimestamp() });
}

/** Changes copiesWanted directly; remaining can never drop below 1 via this path. */
export async function setCopiesWanted(
  uid: string,
  card: Card,
  copiesWanted: number
): Promise<void> {
  const next = Math.max(card.copiesAcquired + 1, copiesWanted);
  await updateDoc(cardDoc(uid, card.id), {
    copiesWanted: next,
    updatedAt: serverTimestamp(),
  });
}

/** Lowers what a Playset entry still needs (or raises it, if negative), removing it at 0. */
function needFewer(batch: WriteBatch, uid: string, missing: Card, amount: number) {
  const stillNeeded = Math.max(0, remainingCopies(missing) - amount);
  if (stillNeeded === 0 && missing.copiesAcquired === 0) {
    batch.delete(cardDoc(uid, missing.id));
    return;
  }
  batch.update(cardDoc(uid, missing.id), {
    copiesWanted: missing.copiesAcquired + stillNeeded,
    ...(stillNeeded === 0 ? { status: "completed", completedAt: serverTimestamp() } : {}),
    updatedAt: serverTimestamp(),
  });
}

export interface CompletedTarget {
  /** Entries of the same version already in Collection. They end up as one. */
  existing: Card[];
  /** The number's Playset entry, if its need should change. */
  missing: Card | null;
  /** How many more copies count toward the playset afterwards. */
  playsetChange: number;
  /** Used for a new Collection entry; an existing one keeps its own setting. */
  excludeFromPlayset: boolean;
}

/** Adds copies to the first of `existing` and folds any duplicates into it. */
function addToExisting(
  batch: WriteBatch,
  uid: string,
  existing: Card[],
  amount: number,
  { notes, lot }: { notes?: string; lot?: Lot } = {}
) {
  const [keep, ...duplicates] = existing;
  const lots = [...existing.flatMap(lotsOf), ...(lot ? [lot] : [])];
  const copies = existing.reduce((sum, c) => sum + c.copiesAcquired, amount);
  batch.update(
    cardDoc(uid, keep.id),
    pruneUndefined({
      copiesWanted: copies,
      copiesAcquired: copies,
      notes: existing.find((c) => c.notes)?.notes || notes,
      lots: lots.length > 0 ? lots : undefined,
      updatedAt: serverTimestamp(),
    })
  );
  for (const card of duplicates) batch.delete(cardDoc(uid, card.id));
}

/** Copies a card's art and identity into a new Collection card. */
function completedCopyOf(card: Omit<NewCardInput, "copiesWanted">, copies: number, excludeFromPlayset: boolean) {
  const { section, imageBase64, imageMimeType, imageUrl, name, cardNumber, productId, printingKey, source } = card;
  return {
    ...buildCardData({
      section,
      imageBase64,
      imageMimeType,
      imageUrl,
      name,
      cardNumber,
      productId,
      printingKey,
      source,
      copiesWanted: copies,
      addAsCompleted: true,
    }),
    ...(excludeFromPlayset ? { excludeFromPlayset } : {}),
  };
}

/**
 * Moves `amount` copies of a Wishlist or Playset card to
 * Collection, in one write. What's left stays on the list; a card with
 * nothing left leaves it.
 */
export async function moveToCompleted(
  uid: string,
  card: Card,
  amount: number,
  { existing, missing, playsetChange, excludeFromPlayset }: CompletedTarget
): Promise<void> {
  const left = Math.max(0, remainingCopies(card) - amount);
  // Older cards can have copies recorded on the list entry itself.
  const moved = card.copiesAcquired + amount;
  const batch = writeBatch(db);

  if (existing.length > 0) {
    addToExisting(batch, uid, existing, moved, { notes: card.notes });
  } else if (left > 0) {
    batch.set(doc(cardsCollection(uid)), completedCopyOf(card, moved, excludeFromPlayset));
  }

  if (left > 0) {
    batch.update(cardDoc(uid, card.id), { copiesWanted: left, copiesAcquired: 0, updatedAt: serverTimestamp() });
  } else if (existing.length > 0) {
    batch.delete(cardDoc(uid, card.id));
  } else {
    batch.update(cardDoc(uid, card.id), {
      status: "completed",
      copiesWanted: moved,
      copiesAcquired: moved,
      chosenVersion: deleteField(),
      ...(excludeFromPlayset ? { excludeFromPlayset } : {}),
      completedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  if (missing && playsetChange !== 0) needFewer(batch, uid, missing, playsetChange);
  await batch.commit();
}

/** What an owned card saves about its catalog version. */
function ownedVersion({ name, cardNumber, imageUrl, printingKey, productId }: CatalogCard) {
  return {
    section: "aa_wishlist" as const,
    name,
    cardNumber,
    imageUrl,
    printingKey,
    productId: productId ?? undefined,
  };
}

/**
 * Adds copies of a catalog version straight to Sell or Incoming. `existing` is
 * that version's entries there. `undo` puts that page back as it was.
 */
export function addVersionTo(
  uid: string,
  to: "selling" | "incoming",
  version: CatalogCard,
  amount: number,
  existing: Card[],
  excludeFromPlayset: boolean,
  wishlist: Card | null = null
): { saved: Promise<void>; undo: () => Promise<void> } {
  const batch = writeBatch(db);
  const added = existing.length === 0 ? doc(cardsCollection(uid)) : null;
  if (added) {
    batch.set(added, { ...completedCopyOf(ownedVersion(version), amount, excludeFromPlayset), status: to });
  } else addToExisting(batch, uid, existing, amount);
  // Bought copies come off the Wishlist.
  if (wishlist) needFewer(batch, uid, wishlist, amount);

  return {
    saved: batch.commit(),
    async undo() {
      const back = writeBatch(db);
      if (added) back.delete(added);
      for (const card of existing) back.set(cardDoc(uid, card.id), savedData(card));
      if (wishlist) back.set(cardDoc(uid, wishlist.id), savedData(wishlist));
      await back.commit();
    },
  };
}

/**
 * Moves copies off a Buylist or Wishlist card into Incoming, once they're
 * bought, lowering what it still needs. `existing` is that version's Incoming
 * entries. `undo` puts both back as they were.
 */
export function moveWantedToIncoming(
  uid: string,
  card: Card,
  amount: number,
  existing: Card[],
  excludeFromPlayset: boolean
): { saved: Promise<void>; undo: () => Promise<void> } {
  const batch = writeBatch(db);
  const added = existing.length === 0 ? doc(cardsCollection(uid)) : null;
  if (added) {
    batch.set(added, { ...completedCopyOf(card, amount, excludeFromPlayset), status: "incoming" });
  } else addToExisting(batch, uid, existing, amount);
  needFewer(batch, uid, card, amount);

  return {
    saved: batch.commit(),
    async undo() {
      const back = writeBatch(db);
      if (added) back.delete(added);
      for (const c of [...existing, card]) back.set(cardDoc(uid, c.id), savedData(c));
      await back.commit();
    },
  };
}

/** A write that's on its way. */
export interface PendingWrite {
  saved: Promise<void>;
  /** Whether these cards have the change already. They get it before it's saved. */
  isShown: (current: Card[]) => boolean;
}

/**
 * Adds owned copies of a catalog version straight to Collection, with their
 * Portfolio details if there are any. `from` is the holding they came out
 * of, changed in the same write. `undo` takes only these copies back out, so it
 * works after more were added. It needs the cards as they are by then, and
 * leaves `from` alone.
 */
export function addVersionToCompleted(
  uid: string,
  version: CatalogCard,
  amount: number,
  { existing, missing, playsetChange, excludeFromPlayset }: CompletedTarget,
  lot?: Lot,
  from?: { id: string; left: NewHolding | null },
  wishlist: Card | null = null
): PendingWrite & { undo: (current: Card[]) => PendingWrite } {
  const batch = writeBatch(db);
  const entry = existing.length > 0 ? cardDoc(uid, existing[0].id) : doc(cardsCollection(uid));
  if (existing.length > 0) {
    addToExisting(batch, uid, existing, amount, { lot });
  } else {
    batch.set(entry, {
      ...completedCopyOf(ownedVersion(version), amount, excludeFromPlayset),
      ...(lot ? { lots: [lot] } : {}),
    });
  }
  if (from?.left) batch.set(holdingDoc(uid, from.id), holdingData(from.left));
  else if (from) batch.delete(holdingDoc(uid, from.id));
  const hasCopies = (copies: number) => (current: Card[]) =>
    (current.find((c) => c.id === entry.id)?.copiesAcquired ?? 0) === copies;
  /** The list entries that need fewer now, and by how many. */
  const lowered: { card: Card; by: number }[] = [];
  const lower = (card: Card, by: number) => {
    needFewer(batch, uid, card, by);
    lowered.push({ card, by: Math.min(by, remainingCopies(card)) });
  };
  if (missing && playsetChange !== 0) lower(missing, playsetChange);
  // Bought copies come off the Wishlist.
  if (wishlist) lower(wishlist, amount);

  return {
    saved: batch.commit(),
    isShown: hasCopies(existing.reduce((sum, c) => sum + c.copiesAcquired, amount)),
    undo(current) {
      const card = current.find((c) => c.id === entry.id && c.status === "completed");
      // Already removed or moved somewhere else.
      if (!card) return { saved: Promise.resolve(), isShown: () => true };
      const back = writeBatch(db);
      const left = Math.max(0, card.copiesAcquired - amount);
      if (left === 0) back.delete(entry);
      else back.update(entry, ownedCount(card, left));
      for (const { card: listed, by } of lowered) {
        const now = current.find((c) => c.id === listed.id && c.status === "active");
        if (now) back.update(cardDoc(uid, now.id), { copiesWanted: now.copiesWanted + by, updatedAt: serverTimestamp() });
        else back.set(cardDoc(uid, listed.id), savedData({ ...listed, copiesWanted: listed.copiesAcquired + by }));
      }
      return { saved: back.commit(), isShown: hasCopies(left) };
    },
  };
}

/** What changes on a Collection card when it has this many copies. */
function ownedCount(card: Card, copies: number) {
  return {
    copiesWanted: copies,
    copiesAcquired: copies,
    // Saved shorter too, so details don't come back if the count goes up again.
    ...(card.lots ? { lots: lotsWithin(card.lots, copies) } : {}),
    updatedAt: serverTimestamp(),
  };
}

/** Switches a Playset card to another version of the same number. Counts stay the same. */
export async function chooseVersion(uid: string, card: Card, to: CatalogCard, isBase: boolean): Promise<void> {
  await updateDoc(cardDoc(uid, card.id), {
    name: to.name,
    imageUrl: to.imageUrl,
    imageBase64: deleteField(),
    imageMimeType: deleteField(),
    cardImageId: deleteField(),
    productId: to.productId ?? deleteField(),
    printingKey: to.printingKey,
    // Stops "Review list" from offering to turn it back into the base.
    chosenVersion: isBase ? deleteField() : true,
    updatedAt: serverTimestamp(),
  });
}

/** Sets whether a Collection card's copies count toward the playset. */
export async function setExcludedFromPlayset(uid: string, card: Card, excluded: boolean): Promise<void> {
  await updateDoc(cardDoc(uid, card.id), {
    excludeFromPlayset: excluded ? true : deleteField(),
    updatedAt: serverTimestamp(),
  });
}

/**
 * Sets a Collection card's owned count directly (uncapped — can exceed 4),
 * or deletes it if set to 0. Used by both the +/- buttons and direct
 * keyboard entry on the owned-count badge.
 */
export async function setCompletedCount(uid: string, card: Card, newCount: number): Promise<void> {
  if (newCount <= 0) {
    await deleteCard(uid, card.id);
    return;
  }
  await updateDoc(cardDoc(uid, card.id), ownedCount(card, newCount));
}

/** Saves a Collection card's copies and their details. `moveTo` adds copies to another portfolio in the same write. */
export async function saveOwned(
  uid: string,
  card: Card,
  copies: number,
  lots: Lot[],
  moveTo?: NewHolding
): Promise<void> {
  const batch = writeBatch(db);
  if (copies <= 0) batch.delete(cardDoc(uid, card.id));
  else {
    batch.update(cardDoc(uid, card.id), {
      copiesWanted: copies,
      copiesAcquired: copies,
      lots: lots.length > 0 ? lots : deleteField(),
      updatedAt: serverTimestamp(),
    });
  }
  if (moveTo) batch.set(newHoldingDoc(uid), holdingData(moveTo));
  await batch.commit();
}

/**
 * Keeps a Playset entry in sync with how many copies of a card
 * are owned in Collection: wants max(0, target - ownedInCompleted), never
 * more — so it's absent entirely once Collection reaches the target, and
 * never overshoots from repeated +/- clicks. Called after every Collection
 * owned-count change. Returns a function that puts Playset back.
 */
export async function reconcileMissingForCompletedCount(
  uid: string,
  source: Pick<Card, "imageBase64" | "imageMimeType" | "imageUrl" | "name" | "cardNumber" | "productId" | "printingKey">,
  ownedInCompleted: number,
  existingMissing: Card | null,
  target: number
): Promise<void> {
  const desired = Math.max(0, target - ownedInCompleted);
  if (desired === 0) {
    if (existingMissing) await deleteCard(uid, existingMissing.id);
    return;
  }
  if (existingMissing) {
    if (existingMissing.copiesWanted === desired) return;
    await updateDoc(cardDoc(uid, existingMissing.id), {
      copiesWanted: desired,
      updatedAt: serverTimestamp(),
    });
    return;
  }
  await addCard(uid, {
    section: "playables",
    imageBase64: source.imageBase64,
    imageMimeType: source.imageMimeType,
    imageUrl: source.imageUrl,
    name: source.name,
    cardNumber: source.cardNumber,
    productId: source.productId,
    printingKey: source.printingKey,
    copiesWanted: desired,
  });
}

