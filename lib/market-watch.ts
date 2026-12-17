import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  writeBatch,
  type Timestamp,
  type Unsubscribe,
} from "firebase/firestore";
import { db } from "./firebase";

/** The card a watch or message is about, saved with it so it can be shown on its own. */
export interface WatchedCard {
  productId: number;
  name: string;
  cardNumber: string;
  imageUrl: string;
}

/** At users/{uid}/watches/{productId}, so there's one per exact version. */
export interface Watch extends WatchedCard {
  /** In dollars. */
  below: number;
  /** A message was sent, and the price hasn't been back up since. */
  alerted: boolean;
}

/** A notification about a price drop, at users/{uid}/messages/{id}. */
export interface Message extends WatchedCard {
  id: string;
  /** The watch's price, and the card's when it dropped below it. In dollars. */
  below: number;
  price: number;
  read: boolean;
  createdAt: Timestamp;
}

const MAX_MESSAGES = 100;

const watchesCollection = (uid: string) => collection(db, "users", uid, "watches");
const messagesCollection = (uid: string) => collection(db, "users", uid, "messages");
const watchDoc = (uid: string, productId: number) => doc(watchesCollection(uid), String(productId));

export function subscribeToWatches(
  uid: string,
  onChange: (watches: Watch[]) => void,
  onError: (error: Error) => void
): Unsubscribe {
  return onSnapshot(
    query(watchesCollection(uid), orderBy("createdAt", "desc")),
    (snapshot) => onChange(snapshot.docs.map((d) => d.data() as Watch)),
    onError
  );
}

/** The newest messages first. */
export function subscribeToMessages(
  uid: string,
  onChange: (messages: Message[]) => void,
  onError: (error: Error) => void
): Unsubscribe {
  return onSnapshot(
    query(messagesCollection(uid), orderBy("createdAt", "desc"), limit(MAX_MESSAGES)),
    (snapshot) =>
      onChange(
        // Estimated, so a message that's still saving has a date too.
        snapshot.docs.map((d) => ({ ...(d.data({ serverTimestamps: "estimate" }) as Omit<Message, "id">), id: d.id }))
      ),
    onError
  );
}

/** Starts watching a card, or changes the price it's watched for. */
export function saveWatch(uid: string, card: WatchedCard, below: number): Promise<void> {
  const { productId, name, cardNumber, imageUrl } = card;
  return setDoc(watchDoc(uid, productId), {
    productId,
    name,
    cardNumber,
    imageUrl,
    below,
    alerted: false,
    createdAt: serverTimestamp(),
  });
}

export const deleteWatch = (uid: string, productId: number) => deleteDoc(watchDoc(uid, productId));

/**
 * Sends a message if a card's price is below its watch, once per drop: the
 * price has to come back up before the next one. A transaction, so two open
 * tabs or devices don't both send it.
 */
export function checkWatch(uid: string, productId: number, price: number): Promise<void> {
  const ref = watchDoc(uid, productId);
  return runTransaction(db, async (tx) => {
    const saved = await tx.get(ref);
    if (!saved.exists()) return;
    const { name, cardNumber, imageUrl, below, alerted } = saved.data() as Watch;
    const isBelow = price < below;
    if (isBelow === alerted) return;
    tx.update(ref, { alerted: isBelow });
    if (!isBelow) return;
    tx.set(doc(messagesCollection(uid)), {
      productId,
      name,
      cardNumber,
      imageUrl,
      below,
      price,
      read: false,
      createdAt: serverTimestamp(),
    });
  });
}

export async function markRead(uid: string, ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const batch = writeBatch(db);
  for (const id of ids) batch.update(doc(messagesCollection(uid), id), { read: true });
  await batch.commit();
}

export const deleteMessage = (uid: string, id: string) => deleteDoc(doc(messagesCollection(uid), id));
