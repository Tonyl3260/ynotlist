import { collection, doc, onSnapshot, writeBatch, type Unsubscribe } from "firebase/firestore";
import { db } from "./firebase";
import type { HoldingDetails } from "./types";

/** Marks a card added on Performance that the catalog leaves out. */
export const PERSONAL = "personal";

/**
 * Cards held outside Collection, at users/{uid}/holdings/{id}: ones the
 * catalog leaves out, and ones from when the user could make more portfolios,
 * which have that portfolio's ID. They never count toward playsets.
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

const holdingsCollection = (uid: string) => collection(db, "users", uid, "holdings");
export const holdingDoc = (uid: string, id: string) => doc(holdingsCollection(uid), id);
const newHoldingDoc = (uid: string) => doc(holdingsCollection(uid));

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
