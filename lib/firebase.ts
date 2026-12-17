import { initializeApp, getApps, type FirebaseApp } from "firebase/app";
import {
  getAuth,
  connectAuthEmulator,
  GoogleAuthProvider,
  type Auth,
} from "firebase/auth";
import {
  initializeFirestore,
  connectFirestoreEmulator,
  persistentLocalCache,
  persistentSingleTabManager,
  type Firestore,
} from "firebase/firestore";

// Never in a production build, even if the variable is set there by mistake.
const useEmulator = process.env.NODE_ENV !== "production" && process.env.NEXT_PUBLIC_USE_EMULATOR === "1";

// Emulators don't validate these, so fall back to placeholders when running
// locally without a real Firebase project configured yet.
const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || (useEmulator ? "demo-api-key" : undefined),
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || (useEmulator ? "localhost" : undefined),
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || (useEmulator ? "demo-pulllist" : undefined),
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || (useEmulator ? "demo-app-id" : undefined),
};

function createApp(): FirebaseApp {
  return getApps().length ? getApps()[0]! : initializeApp(firebaseConfig);
}

const app = createApp();

export const auth: Auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

export const db: Firestore = initializeFirestore(app, {
  localCache: persistentLocalCache({
    tabManager: persistentSingleTabManager({}),
  }),
});

// Connect to emulators exactly once, guarded against Next.js dev HMR re-running this module.
declare global {
  var __pulllistEmulatorsConnected: boolean | undefined;
}

if (useEmulator && typeof window !== "undefined" && !globalThis.__pulllistEmulatorsConnected) {
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  connectFirestoreEmulator(db, "127.0.0.1", 8080);
  globalThis.__pulllistEmulatorsConnected = true;
}
