"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import {
  createUserWithEmailAndPassword,
  getRedirectResult,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut as firebaseSignOut,
  type User,
} from "firebase/auth";
import { FirebaseError } from "firebase/app";
import { auth, googleProvider } from "./firebase";
import { isStandalone } from "./pwa";

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  /** Why the trip to Google and back in the same window failed. */
  redirectError: unknown;
  /** Also makes the account, the first time. */
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  /** Makes the account and signs in to it. */
  signUpWithEmail: (email: string, password: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  /** Emails a link that confirms the user's address is theirs. */
  sendConfirmation: () => Promise<void>;
  signOut: () => Promise<void>;
}

/**
 * Whether signing in can go to Google and back in the same window. It works
 * only when Firebase's sign-in page is on this site (the /__/auth rewrite in
 * next.config.ts, with NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN set to this site's
 * address): from firebaseapp.com, Safari hides the result from the app.
 */
function canRedirect(): boolean {
  return auth.config.authDomain === location.host;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [redirectError, setRedirectError] = useState<unknown>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setLoading(false);
    });
    // Back from Google (see signInWithGoogle). A success signs in through
    // onAuthStateChanged; only a failure needs showing.
    if (canRedirect()) getRedirectResult(auth).catch(setRedirectError);
    return unsubscribe;
  }, []);

  async function signInWithGoogle() {
    setRedirectError(null);
    // From the home screen, a popup opens in a separate browser that on an
    // iPhone can't hand the sign-in back.
    if (isStandalone() && canRedirect()) {
      await signInWithRedirect(auth, googleProvider);
      return;
    }
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const blocked = err instanceof FirebaseError && err.code === "auth/popup-blocked";
      if (!blocked || !canRedirect()) throw err;
      await signInWithRedirect(auth, googleProvider);
    }
  }

  async function signInWithEmail(email: string, password: string) {
    await signInWithEmailAndPassword(auth, email, password);
  }

  async function signUpWithEmail(email: string, password: string) {
    await createUserWithEmailAndPassword(auth, email, password);
  }

  async function resetPassword(email: string) {
    try {
      await sendPasswordResetEmail(auth, email);
    } catch (err) {
      // Don't reveal whether an email has an account.
      if (!(err instanceof FirebaseError && err.code === "auth/user-not-found")) throw err;
    }
  }

  async function sendConfirmation() {
    if (auth.currentUser) await sendEmailVerification(auth.currentUser);
  }

  async function signOut() {
    await firebaseSignOut(auth);
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        redirectError,
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        resetPassword,
        sendConfirmation,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
