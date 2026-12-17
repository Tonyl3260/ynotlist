import { doc, runTransaction } from "firebase/firestore";
import { db } from "./firebase";
import { sharedDoc } from "./share";

/** Matches the rule in firestore.rules. Lowercase only, so "Tony" and "tony" can't be two people. */
const USERNAME_PATTERN = /^[a-z0-9][a-z0-9_]{2,19}$/;
export const USERNAME_HINT = "3 to 20 letters, numbers or underscores, starting with a letter or number.";
export const MAX_USERNAME = 20;

export const isValidUsername = (name: string) => USERNAME_PATTERN.test(name);

/** "@Monkey D" -> "monkeyd". Other symbols stay, so the user is told about them. */
export const normalizeUsername = (typed: string) => typed.toLowerCase().replace(/\s/g, "").replace(/^@+/, "");

export class UsernameTakenError extends Error {}

const profileDoc = (uid: string) => doc(db, "users", uid, "settings", "profile");
/** Who owns a username. Firestore allows one document per ID, which is what makes names unique. */
const claimDoc = (name: string) => doc(db, "usernames", name);

/**
 * Takes a username and gives up the old one, all or nothing. The public page
 * under the old name goes too; SharePublisher puts it up under the new one.
 * With `onlyIfNone`, does nothing if the user already has a username.
 */
async function claim(uid: string, name: string, onlyIfNone: boolean): Promise<void> {
  await runTransaction(db, async (tx) => {
    const profile = (await tx.get(profileDoc(uid))).data();
    const owner = (await tx.get(claimDoc(name))).data()?.uid;
    const old: string | undefined = profile?.handle;
    if (old === name || (old && onlyIfNone)) return;
    if (owner && owner !== uid) throw new UsernameTakenError();

    if (!owner) tx.set(claimDoc(name), { uid });
    if (old) {
      tx.delete(claimDoc(old));
      tx.delete(sharedDoc(old));
    }
    // Links used to have a random ID. A username is easy to guess, so sharing
    // under it has to be turned on again.
    if (profile?.shareId) tx.delete(sharedDoc(profile.shareId));
    tx.set(profileDoc(uid), { handle: name, ...(profile?.shareId ? { shareId: "", sharing: false } : {}) }, { merge: true });
  });
}

/** Throws UsernameTakenError if someone else has it. */
export const changeUsername = (uid: string, name: string) => claim(uid, name, false);

/** Gives a user without a username one based on `wanted`, with digits added if it's taken. */
export async function claimFirstUsername(uid: string, wanted: string): Promise<void> {
  const cleaned = wanted.toLowerCase().replace(/[^a-z0-9_]/g, "").replace(/^_+/, "");
  const base = (cleaned.length >= 3 ? cleaned : `user${cleaned}`).slice(0, MAX_USERNAME);
  for (let attempt = 0; attempt < 6; attempt++) {
    const digits = attempt === 0 ? "" : String(Math.floor(1000 + Math.random() * 9000));
    try {
      await claim(uid, base.slice(0, MAX_USERNAME - digits.length) + digits, true);
      return;
    } catch (err) {
      if (!(err instanceof UsernameTakenError)) throw err;
    }
  }
}
