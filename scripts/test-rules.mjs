import {
  initializeTestEnvironment,
  assertSucceeds,
  assertFails,
} from "@firebase/rules-unit-testing";
import { readFileSync } from "node:fs";
import {
  doc,
  getDoc,
  setDoc,
  deleteDoc,
  collection,
  getDocs,
  writeBatch,
} from "firebase/firestore";

const testEnv = await initializeTestEnvironment({
  projectId: "demo-pulllist-rules-test",
  firestore: {
    rules: readFileSync("firestore.rules", "utf8"),
    host: "127.0.0.1",
    port: 8080,
  },
});

const aliceCtx = testEnv.authenticatedContext("alice");
const bobCtx = testEnv.authenticatedContext("bob");
const anonCtx = testEnv.unauthenticatedContext();

const aliceDb = aliceCtx.firestore();
const bobDb = bobCtx.firestore();
const anonDb = anonCtx.firestore();

// Seed a card for alice, bypassing rules.
await testEnv.withSecurityRulesDisabled(async (context) => {
  const db = context.firestore();
  await setDoc(doc(db, "users/alice/cards/card1"), {
    section: "aa_wishlist",
    status: "active",
    imageBase64: "deadbeef",
    imageMimeType: "image/webp",
    copiesWanted: 1,
    copiesAcquired: 0,
  });
});

// Alice can read and write her own card.
await assertSucceeds(getDoc(doc(aliceDb, "users/alice/cards/card1")));
await assertSucceeds(
  setDoc(doc(aliceDb, "users/alice/cards/card2"), {
    section: "playables",
    status: "active",
    imageBase64: "cafebabe",
    imageMimeType: "image/jpeg",
    copiesWanted: 2,
    copiesAcquired: 0,
  })
);

// Bob cannot read alice's card.
await assertFails(getDoc(doc(bobDb, "users/alice/cards/card1")));
// Bob cannot write to alice's path.
await assertFails(
  setDoc(doc(bobDb, "users/alice/cards/card3"), {
    section: "playables",
    status: "active",
    imageBase64: "x",
    imageMimeType: "image/jpeg",
    copiesWanted: 1,
    copiesAcquired: 0,
  })
);
// Bob cannot delete alice's card.
await assertFails(deleteDoc(doc(bobDb, "users/alice/cards/card1")));
// Bob cannot list alice's collection.
await assertFails(getDocs(collection(bobDb, "users/alice/cards")));

// Unauthenticated users cannot read or write anyone's cards.
await assertFails(getDoc(doc(anonDb, "users/alice/cards/card1")));
await assertFails(
  setDoc(doc(anonDb, "users/alice/cards/card4"), {
    section: "playables",
    status: "active",
    imageBase64: "x",
    imageMimeType: "image/jpeg",
    copiesWanted: 1,
    copiesAcquired: 0,
  })
);

// Portfolios, holdings, decks, watches and messages: owner only.
for (const path of ["portfolios/p1", "holdings/h1", "decks/d1", "watches/1", "messages/m1"]) {
  await assertSucceeds(setDoc(doc(aliceDb, `users/alice/${path}`), { name: "For Sale" }));
  await assertSucceeds(getDoc(doc(aliceDb, `users/alice/${path}`)));
  for (const other of [bobDb, anonDb]) {
    await assertFails(getDoc(doc(other, `users/alice/${path}`)));
    await assertFails(setDoc(doc(other, `users/alice/${path}`), { name: "x" }));
    await assertFails(deleteDoc(doc(other, `users/alice/${path}`)));
  }
}

// Usernames: one owner each, claimed together with the owner's settings.
const profile = (db, uid) => doc(db, `users/${uid}/settings/profile`);
const claim = (db, uid, name) => {
  const batch = writeBatch(db);
  batch.set(doc(db, `usernames/${name}`), { uid });
  batch.set(profile(db, uid), { handle: name }, { merge: true });
  return batch.commit();
};
await assertFails(setDoc(doc(aliceDb, "usernames/alice"), { uid: "alice" }));
await assertSucceeds(claim(aliceDb, "alice", "alice"));
await assertFails(claim(bobDb, "bob", "alice"));
await assertFails(claim(bobDb, "alice", "bobby"));
await assertFails(claim(bobDb, "bob", "Bob"));
await assertFails(claim(bobDb, "bob", "ab"));
await assertSucceeds(claim(bobDb, "bob", "bobby"));
await assertFails(deleteDoc(doc(bobDb, "usernames/alice")));
await assertFails(getDoc(doc(anonDb, "usernames/alice")));
await assertFails(getDocs(collection(bobDb, "usernames")));
await assertFails(getDoc(profile(bobDb, "alice")));

// Sharing: only under your own username, and only while it's on.
const shared = (uid) => ({ uid, displayName: "Alice", lists: {} });
await assertFails(setDoc(doc(aliceDb, "shared/alice"), shared("alice")));
await assertSucceeds(setDoc(profile(aliceDb, "alice"), { sharing: true }, { merge: true }));
await assertSucceeds(setDoc(doc(aliceDb, "shared/alice"), shared("alice")));
await assertFails(setDoc(doc(aliceDb, "shared/bobby"), shared("alice")));
// Anyone can open a page, but nobody can list them.
await assertSucceeds(getDoc(doc(anonDb, "shared/alice")));
await assertFails(getDocs(collection(anonDb, "shared")));
// Someone else can't change or delete it.
await assertSucceeds(setDoc(profile(bobDb, "bob"), { sharing: true }, { merge: true }));
await assertFails(setDoc(doc(bobDb, "shared/alice"), shared("bob")));
await assertFails(deleteDoc(doc(bobDb, "shared/alice")));
await assertFails(deleteDoc(doc(anonDb, "shared/alice")));
// Once turned off, a late write can't bring it back.
await assertSucceeds(deleteDoc(doc(aliceDb, "shared/alice")));
await assertSucceeds(setDoc(profile(aliceDb, "alice"), { sharing: false }, { merge: true }));
await assertFails(setDoc(doc(aliceDb, "shared/alice"), shared("alice")));
// Changing a username frees the old one.
const rename = writeBatch(aliceDb);
rename.set(doc(aliceDb, "usernames/alice2"), { uid: "alice" });
rename.delete(doc(aliceDb, "usernames/alice"));
rename.delete(doc(aliceDb, "shared/alice"));
rename.set(profile(aliceDb, "alice"), { handle: "alice2" }, { merge: true });
await assertSucceeds(rename.commit());

await testEnv.cleanup();

console.log("All Firestore security rule checks passed.");
