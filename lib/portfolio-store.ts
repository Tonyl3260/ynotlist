import {
  addDoc,
  collection,
  doc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from "firebase/firestore";
import { db } from "./firebase";
import type { HoldingDetails } from "./types";

/** The built-in portfolio. Its cards are the Collection ones, plus any the catalog leaves out. */
export const PERSONAL = "personal";

/** One the user made, at users/{uid}/portfolios/{id}. */
export interface Portfolio {
  id: string;
  name: string;
}

/**
 * Cards held outside Collection, at users/{uid}/holdings/{id}: everything in
 * the user's own portfolios, and cards in Personal Collection that the
 * catalog leaves out. They never count toward playsets.
 */
export interface SavedHolding extends HoldingDetails {
  id: string;
  portfolioId: string;
  productId: number;
  set: string;
  name: string;
  cardNumber: string;
  imageUrl: string;
  quantity: number;
}
export type NewHolding = Omit<SavedHolding, "id">;

const BATCH_LIMIT = 500;

const portfoliosCollection = (uid: string) => collection(db, "users", uid, "portfolios");
const holdingsCollection = (uid: string) => collection(db, "users", uid, "holdings");
export const holdingDoc = (uid: string, id: string) => doc(holdingsCollection(uid), id);
export const newHoldingDoc = (uid: string) => doc(holdingsCollection(uid));

/** Firestore rejects undefined values. Takes exactly the saved fields, so nothing else slips in. */
export function holdingData(h: NewHolding) {
  const { portfolioId, productId, set, name, cardNumber, imageUrl, quantity, addedOn, pricePaid, condition, notes } = h;
  return {
    portfolioId,
    productId,
    set,
    name,
    cardNumber,
    imageUrl,
    quantity,
    addedOn,
    ...(pricePaid !== undefined ? { pricePaid } : {}),
    ...(condition ? { condition } : {}),
    ...(notes ? { notes } : {}),
  };
}

export function subscribeToPortfolios(
  uid: string,
  onChange: (portfolios: Portfolio[]) => void,
  onError: (error: Error) => void
): Unsubscribe {
  return onSnapshot(
    query(portfoliosCollection(uid), orderBy("createdAt")),
    (snapshot) => onChange(snapshot.docs.map((d) => ({ id: d.id, name: d.data().name as string }))),
    onError
  );
}

export function subscribeToHoldings(
  uid: string,
  onChange: (holdings: SavedHolding[]) => void,
  onError: (error: Error) => void
): Unsubscribe {
  return onSnapshot(
    holdingsCollection(uid),
    (snapshot) => onChange(snapshot.docs.map((d) => ({ ...(d.data() as NewHolding), id: d.id }))),
    onError
  );
}

export async function createPortfolio(uid: string, name: string): Promise<string> {
  return (await addDoc(portfoliosCollection(uid), { name, createdAt: serverTimestamp() })).id;
}

export async function renamePortfolio(uid: string, id: string, name: string): Promise<void> {
  await updateDoc(doc(portfoliosCollection(uid), id), { name });
}

/** Deletes a portfolio and what's in it. The portfolio goes last, so a failure partway can be retried. */
export async function deletePortfolio(uid: string, id: string): Promise<void> {
  const { docs } = await getDocs(query(holdingsCollection(uid), where("portfolioId", "==", id)));
  for (let i = 0; i < docs.length; i += BATCH_LIMIT) {
    const batch = writeBatch(db);
    for (const d of docs.slice(i, i + BATCH_LIMIT)) batch.delete(d.ref);
    await batch.commit();
  }
  const batch = writeBatch(db);
  batch.delete(doc(portfoliosCollection(uid), id));
  await batch.commit();
}

/** Several changes to holdings in one write: null deletes, no ID creates. */
export async function writeHoldings(
  uid: string,
  changes: { id?: string; holding: NewHolding | null }[]
): Promise<void> {
  const batch = writeBatch(db);
  for (const { id, holding } of changes) {
    const ref = id ? holdingDoc(uid, id) : newHoldingDoc(uid);
    if (holding) batch.set(ref, holdingData(holding));
    else batch.delete(ref);
  }
  await batch.commit();
}
