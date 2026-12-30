import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { db } from "./firebase";
import { resolveCatalogCard } from "./catalog";
import { remainingCopies, type Card } from "./types";

export type ShareList = "wishlist" | "missing" | "completed";
export type ShareLists = Record<ShareList, boolean>;

export const SHARE_LISTS: { id: ShareList; label: string }[] = [
  { id: "wishlist", label: "Wishlist" },
  { id: "missing", label: "Playset" },
  { id: "completed", label: "Collection" },
];
export const DEFAULT_SHARE_LISTS: ShareLists = { wishlist: true, missing: false, completed: false };

/** All that's public about a card: no notes, pasted photos or dates. */
export interface SharedCard {
  productId?: number;
  name: string;
  cardNumber: string;
  copies: number;
}

/**
 * The public copy at shared/{username}, which anyone with the link can read.
 * The user's own cards stay private. Lists that aren't shared are left out.
 */
export interface SharedProfile {
  uid: string;
  displayName: string;
  username: string;
  photoUrl: string | null;
  lists: Partial<Record<ShareList, SharedCard[]>>;
}

export const sharedDoc = (shareId: string) => doc(db, "shared", shareId);

export const shareUrl = (shareId: string) => `${window.location.origin}/share?id=${shareId}`;

function listOf(card: Card): ShareList | null {
  if (card.status === "completed") return "completed";
  if (card.status === "selling" || card.status === "incoming") return null;
  if (card.section === "aa_wishlist") return "wishlist";
  return card.section === "playables" ? "missing" : null;
}

export function buildSharedLists(cards: Card[], lists: ShareLists): SharedProfile["lists"] {
  const shared: SharedProfile["lists"] = {};
  for (const { id } of SHARE_LISTS) if (lists[id]) shared[id] = [];
  for (const card of cards) {
    const list = listOf(card);
    const copies = card.status === "completed" ? card.copiesAcquired : remainingCopies(card);
    if (!list || !shared[list] || copies === 0) continue;
    const printing = resolveCatalogCard(card);
    shared[list].push({
      ...(printing?.productId ? { productId: printing.productId } : {}),
      name: card.name || printing?.name || "Untitled card",
      cardNumber: card.cardNumber ?? "",
      copies,
    });
  }
  return shared;
}

export async function publishShared(shareId: string, profile: SharedProfile): Promise<void> {
  await setDoc(sharedDoc(shareId), { ...profile, updatedAt: serverTimestamp() });
}

export async function loadShared(shareId: string): Promise<SharedProfile | null> {
  return ((await getDoc(sharedDoc(shareId))).data() as SharedProfile | undefined) ?? null;
}
