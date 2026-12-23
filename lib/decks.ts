import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  FieldPath,
  increment,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  Timestamp,
  type Unsubscribe,
} from "firebase/firestore";
import { DON_RARITY } from "./blocks";
import {
  catalogCards,
  colorsOf,
  compareBySetRecency,
  findBasePrinting,
  getCardVersions,
  isLeaderNumber,
  resolveCatalogCard,
} from "./catalog";
import { db } from "./firebase";
import { remainingCopies, type Card, type CatalogCard } from "./types";

export const DECK_SIZE = 50;
export const DON_SIZE = 10;
const MAX_COPIES = 4;

/** At users/{uid}/decks/{id}. Goes by card number, since any version of a card can be played. */
export interface Deck {
  id: string;
  name: string;
  /** The leader's card number. Not part of the 50. */
  leader: string;
  /** Card number -> copies, without the leader. */
  cards: Record<string, number>;
  /** Card number -> productId of the version picked for this deck. Only its picture and price change. */
  versions: Record<string, number>;
  /** The DON!! cards: card number -> copies. Not part of the 50. */
  don: Record<string, number>;
  /** When it was made, in milliseconds. */
  createdAt: number;
  /** Its place in the user's own order. Absent until they rearrange their decks after making it. */
  position?: number;
  /** Opening hands kept and sent back on the Mulligan tab. */
  keeps: number;
  mulligans: number;
}

export type DeckSort = "custom" | "newest" | "oldest" | "name" | "set";

/** Decks that tie are newest first. In the user's own order, so are decks they haven't placed yet, before the rest. */
export function sortDecks(decks: Deck[], sort: DeckSort): Deck[] {
  const sorted = [...decks].sort((a, b) => b.createdAt - a.createdAt);
  if (sort === "custom") return sorted.sort((a, b) => (a.position ?? -1) - (b.position ?? -1));
  if (sort === "oldest") return sorted.reverse();
  if (sort === "name") return sorted.sort((a, b) => a.name.localeCompare(b.name));
  if (sort === "set") {
    return sorted.sort((a, b) => {
      const [leaderA, leaderB] = [deckCard(a.leader), deckCard(b.leader)];
      if (!leaderA || !leaderB) return Number(!leaderA) - Number(!leaderB);
      return compareBySetRecency(leaderA, leaderB);
    });
  }
  return sorted;
}

/** One printing per card number: the base one, or the cheapest if there's no base. */
const byNumber = new Map<string, CatalogCard>();
for (const { cardNumber } of catalogCards) {
  if (!byNumber.has(cardNumber)) byNumber.set(cardNumber, getCardVersions(cardNumber)[0]);
}
const inOrder = [...byNumber.values()].sort(
  (a, b) => compareBySetRecency(a, b) || a.cardNumber.localeCompare(b.cardNumber)
);
export const deckLeaders = inOrder.filter((c) => isLeaderNumber(c.cardNumber));
export const donCards = inOrder
  .filter((c) => c.rarity === DON_RARITY)
  .sort((a, b) => a.name.localeCompare(b.name) || a.set.localeCompare(b.set));
/** Everything but leaders and DON!! cards. */
const playable = inOrder.filter((c) => c.rarity !== DON_RARITY && !isLeaderNumber(c.cardNumber));

/** Null for a card that's no longer in the catalog. */
export const deckCard = (cardNumber: string): CatalogCard | null => byNumber.get(cardNumber) ?? null;

/** The version a deck shows for a card: the one picked for it, or the usual one. */
export function deckVersion(deck: Deck, cardNumber: string): CatalogCard | null {
  const productId = deck.versions[cardNumber];
  const picked = productId ? resolveCatalogCard({ productId }) : null;
  return picked?.cardNumber === cardNumber ? picked : deckCard(cardNumber);
}

/** A deck can only have its leader's colors. */
export function matchesLeader(card: CatalogCard, leader: CatalogCard | null): boolean {
  const allowed = colorsOf(leader);
  return colorsOf(card).every((c) => allowed.includes(c));
}

export const cardsForLeader = (leader: CatalogCard | null): CatalogCard[] =>
  playable.filter((c) => matchesLeader(c, leader));

/** 4, except for the few cards whose text allows any number. */
export function maxCopies(card: CatalogCard): number {
  return card.anyNumber ? DECK_SIZE : MAX_COPIES;
}

/** The text of a leader that limits which cards its deck can have. The app can't check it, so it's shown instead. */
export function leaderRule(leader: CatalogCard | null): string | null {
  return leader?.deckRule ?? null;
}

export interface DeckRow {
  card: CatalogCard;
  /** The version picked for this deck, or the same as `card`. */
  version: CatalogCard;
  count: number;
  /** Copies owned of this number, up to `count`. */
  owned: number;
}

function rowsOf(deck: Deck, counts: Record<string, number>, owned: Map<string, number>): DeckRow[] {
  return Object.entries(counts).flatMap(([number, count]) => {
    const card = deckCard(number);
    return card && count > 0
      ? [{ card, version: deckVersion(deck, number) ?? card, count, owned: Math.min(count, owned.get(number) ?? 0) }]
      : [];
  });
}

export const donRows = (deck: Deck, owned: Map<string, number>): DeckRow[] =>
  rowsOf(deck, deck.don, owned).sort((a, b) => a.card.name.localeCompare(b.card.name));

/** The deck's cards by cost, then number. */
export function deckRows(deck: Deck, owned: Map<string, number>): DeckRow[] {
  return rowsOf(deck, deck.cards, owned).sort(
    (a, b) => Number(a.card.cost) - Number(b.card.cost) || a.card.cardNumber.localeCompare(b.card.cardNumber)
  );
}

export interface DeckUse {
  deck: Deck;
  count: number;
}

/** Card number -> the other decks that have it, leaders included. */
export function usesInOtherDecks(decks: Deck[], deckId: string): Map<string, DeckUse[]> {
  const uses = new Map<string, DeckUse[]>();
  for (const deck of decks) {
    if (deck.id === deckId) continue;
    const leader = deck.leader ? [[deck.leader, 1] as const] : [];
    for (const [number, count] of [...leader, ...Object.entries(deck.cards)]) {
      uses.set(number, [...(uses.get(number) ?? []), { deck, count }]);
    }
  }
  return uses;
}

/** True if the copies owned are enough for every deck to be built at the same time. */
export const coversAllDecks = (count: number, uses: DeckUse[], owned: number): boolean =>
  owned >= uses.reduce((sum, u) => sum + u.count, count);

export const deckCount = (deck: Deck): number => Object.values(deck.cards).reduce((sum, n) => sum + n, 0);

/** What still has to change before the deck can be played. Empty when it's done. */
export function deckProblems(rows: DeckRow[], leader: CatalogCard | null, don: DeckRow[]): string[] {
  const plural = (n: number) => `${n} card${n === 1 ? "" : "s"}`;
  const total = rows.reduce((sum, r) => sum + r.count, 0);
  const problems: string[] = [];
  if (!leader) problems.push("Pick a leader.");
  if (total < DECK_SIZE) problems.push(`Add ${plural(DECK_SIZE - total)}.`);
  if (total > DECK_SIZE) problems.push(`Take out ${plural(total - DECK_SIZE)}.`);
  // Without a leader, every card would be the wrong color.
  const wrongColor = leader ? rows.filter((r) => !matchesLeader(r.card, leader)) : [];
  if (wrongColor.length > 0) {
    problems.push(`Not in the leader's colors: ${wrongColor.map((r) => r.card.cardNumber).join(", ")}.`);
  }
  const donCount = don.reduce((sum, r) => sum + r.count, 0);
  // Two devices can each add some at the same time.
  if (donCount > DON_SIZE) problems.push(`Take out ${donCount - DON_SIZE} DON!!.`);
  return problems;
}

/** What a deck needs that Playset doesn't already cover. */
export interface MissingChange {
  card: CatalogCard;
  needed: number;
  /** Already on Playset, but for fewer copies. */
  entry: Card | null;
}

export function missingChanges(rows: DeckRow[], cards: Card[]): MissingChange[] {
  return rows.flatMap(({ card, count, owned }) => {
    const needed = count - owned;
    // Playset only takes base versions.
    if (needed <= 0 || !findBasePrinting(card.cardNumber)) return [];
    const entry =
      cards.find((c) => c.section === "playables" && c.status === "active" && c.cardNumber === card.cardNumber) ?? null;
    return entry && remainingCopies(entry) >= needed ? [] : [{ card, needed, entry }];
  });
}

/** One line per card, like "4xOP01-016", leader first. Deck simulators read this format, so it has no DON!! cards. */
export function deckList(deck: Deck, rows: DeckRow[]): string {
  return [...(deck.leader ? [`1x${deck.leader}`] : []), ...rows.map((r) => `${r.count}x${r.card.cardNumber}`)].join("\n");
}

export interface ParsedDeckList {
  leaders: CatalogCard[];
  /** Card number -> copies, without leaders. */
  cards: Record<string, number>;
  /** Card numbers the catalog doesn't have. */
  unknown: string[];
  /** Card numbers listed with more copies than a deck can have. */
  reduced: string[];
  /** Lines that aren't a count and a card number. */
  unreadable: string[];
}

/** Reads lines like "4xOP18-100" or "4 OP18-100 Name". A card listed twice is added up. */
export function parseDeckList(text: string): ParsedDeckList {
  const leaders = new Map<string, CatalogCard>();
  const cards: Record<string, number> = {};
  const unknown = new Set<string>();
  const reduced = new Set<string>();
  const unreadable: string[] = [];
  for (const line of text.split("\n").map((l) => l.trim())) {
    if (!line) continue;
    const match = line.match(/^(\d{1,2})\s*[x×]?\s*([a-z]{1,4}\d{0,2}-\d{3})(?!\d)/i);
    const count = Number(match?.[1]);
    if (!match || count === 0) {
      unreadable.push(line.slice(0, 40));
      continue;
    }
    const number = match[2].toUpperCase();
    const card = deckCard(number);
    if (!card) unknown.add(number);
    else if (isLeaderNumber(number)) leaders.set(number, card);
    else {
      const wanted = (cards[number] ?? 0) + count;
      cards[number] = Math.min(wanted, maxCopies(card));
      if (wanted > cards[number]) reduced.add(number);
    }
  }
  return { leaders: [...leaders.values()], cards, unknown: [...unknown], reduced: [...reduced], unreadable };
}

const decksCollection = (uid: string) => collection(db, "users", uid, "decks");
const deckDoc = (uid: string, id: string) => doc(decksCollection(uid), id);

export function subscribeToDecks(
  uid: string,
  onChange: (decks: Deck[]) => void,
  onError: (error: Error) => void
): Unsubscribe {
  return onSnapshot(
    query(decksCollection(uid), orderBy("createdAt", "desc")),
    (snapshot) =>
      onChange(
        snapshot.docs.map((d) => {
          // A new deck has no time from the server yet, so it's estimated.
          const data = d.data({ serverTimestamps: "estimate" });
          const {
            name,
            leader,
            cards,
            versions = {},
            don = {},
            position,
            keeps = 0,
            mulligans = 0,
          } = data as Omit<Deck, "versions" | "don" | "keeps" | "mulligans"> & Partial<Deck>;
          const createdAt = (data.createdAt as Timestamp).toMillis();
          return { id: d.id, name, leader, cards, versions, don, createdAt, position, keeps, mulligans };
        })
      ),
    onError
  );
}

/** The ID is ready right away, so the deck can open while it saves. */
export function createDeck(
  uid: string,
  name: string,
  leader: string,
  cards: Deck["cards"] = {}
): { id: string; saved: Promise<void> } {
  const ref = doc(decksCollection(uid));
  return { id: ref.id, saved: setDoc(ref, { name, leader, cards, createdAt: serverTimestamp() }) };
}

export const renameDeck = (uid: string, id: string, name: string) => updateDoc(deckDoc(uid, id), { name });

/** Saves the user's own order, as every deck's ID. Only changes the decks that moved. */
export function saveDeckOrder(uid: string, decks: Deck[], ids: string[]): Promise<void> {
  const batch = writeBatch(db);
  for (const { id, position } of decks) {
    const next = ids.indexOf(id);
    if (next >= 0 && next !== position) batch.update(deckDoc(uid, id), { position: next });
  }
  return batch.commit();
}

export const setDeckLeader = (uid: string, id: string, leader: string) => updateDoc(deckDoc(uid, id), { leader });

/** Replaces every card in the deck, but not its DON!! cards. */
export const setDeckCards = (uid: string, id: string, leader: string, cards: Deck["cards"]) =>
  updateDoc(deckDoc(uid, id), { leader, cards });

/** Counts one Keep or Mulligan choice on the Mulligan tab. */
export const recordOpeningHand = (uid: string, id: string, choice: "keep" | "mulligan") =>
  updateDoc(deckDoc(uid, id), choice === "keep" ? { keeps: increment(1) } : { mulligans: increment(1) });

/**
 * The exact chance that `seen` cards from a shuffled deck of `size` include at least one of `hits` cards
 * (the hypergeometric distribution).
 */
export function chanceOfAtLeastOne(size: number, hits: number, seen: number): number {
  if (hits <= 0 || seen <= 0) return 0;
  if (seen > size - hits) return 1;
  // The chance of none: every card seen is one of the others.
  let none = 1;
  for (let i = 0; i < seen; i++) none *= (size - hits - i) / (size - i);
  return 1 - none;
}

/** Changes only this card, so edits from another device aren't overwritten. */
export const setDeckCopies = (uid: string, id: string, cardNumber: string, count: number) =>
  updateDoc(deckDoc(uid, id), new FieldPath("cards", cardNumber), count > 0 ? count : deleteField());

export const setDeckDon = (uid: string, id: string, cardNumber: string, count: number) =>
  updateDoc(deckDoc(uid, id), new FieldPath("don", cardNumber), count > 0 ? count : deleteField());

/** Null goes back to the usual version. */
export const setDeckVersion = (uid: string, id: string, cardNumber: string, productId: number | null) =>
  updateDoc(deckDoc(uid, id), new FieldPath("versions", cardNumber), productId ?? deleteField());

export const deleteDeck = (uid: string, id: string) => deleteDoc(deckDoc(uid, id));

/** Puts a deleted deck back as it was, with the same ID, for Undo. */
export function restoreDeck(uid: string, deck: Deck): Promise<void> {
  const { id, createdAt, position, ...data } = deck;
  return setDoc(deckDoc(uid, id), {
    ...data,
    ...(position === undefined ? {} : { position }),
    createdAt: Timestamp.fromMillis(createdAt),
  });
}
