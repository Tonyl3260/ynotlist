import { doc, onSnapshot, setDoc, type Unsubscribe } from "firebase/firestore";
import { ANNOUNCEMENTS, type Announcement } from "./announcement-list";
import { db } from "./firebase";

type State = "read" | "deleted";

export interface News extends Announcement {
  read: boolean;
}

/** One document per user, announcement ID -> what they did with it. */
const stateDoc = (uid: string) => doc(db, "users", uid, "settings", "announcements");

/** The announcements a user hasn't deleted. */
export function subscribeToNews(
  uid: string,
  onChange: (news: News[]) => void,
  onError: (error: Error) => void
): Unsubscribe {
  return onSnapshot(
    stateDoc(uid),
    (snapshot) => {
      const states = (snapshot.data() ?? {}) as Record<string, State>;
      onChange(
        ANNOUNCEMENTS.filter((a) => states[a.id] !== "deleted").map((a) => ({ ...a, read: states[a.id] === "read" }))
      );
    },
    onError
  );
}

export async function markNewsRead(uid: string, ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  await setDoc(stateDoc(uid), Object.fromEntries(ids.map((id) => [id, "read" satisfies State])), { merge: true });
}

export const deleteNews = (uid: string, id: string) =>
  setDoc(stateDoc(uid), { [id]: "deleted" satisfies State }, { merge: true });
