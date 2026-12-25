"use client";

import { FirebaseError } from "firebase/app";
import { useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { isInAppBrowser } from "@/lib/pwa";
import { Wordmark } from "./AppNav";
import { CardFan } from "./Logo";

type Mode = "signIn" | "signUp" | "reset";

const MIN_PASSWORD = 8;

const TEXT: Record<Mode, { title: string; submit: string; busy: string }> = {
  signIn: { title: "Sign in", submit: "Sign in", busy: "Signing in…" },
  signUp: { title: "Create your account", submit: "Create account", busy: "Creating account…" },
  reset: { title: "Reset your password", submit: "Email me a link", busy: "Sending…" },
};

function errorText(err: unknown): string {
  switch (err instanceof FirebaseError ? err.code : "") {
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "That email and password don't match an account. If you signed up with Google, use the Google button.";
    case "auth/email-already-in-use":
      return "That email already has an account. Sign in instead, with Google if that's how you signed up.";
    case "auth/invalid-email":
      return "That email address doesn't look right.";
    case "auth/weak-password":
    case "auth/password-does-not-meet-requirements":
      return "That password is too easy to guess. Try a longer one.";
    case "auth/too-many-requests":
      return "Too many tries. Wait a few minutes, or reset your password.";
    case "auth/user-disabled":
      return "This account has been turned off.";
    case "auth/network-request-failed":
      return "Couldn't connect. Check your internet and try again.";
    case "auth/popup-blocked":
      return "Your browser blocked the Google window. Allow pop-ups for this site, then try again.";
    case "auth/popup-closed-by-user":
    case "auth/cancelled-popup-request":
      return "The Google window closed before you finished. Try again.";
    case "auth/operation-not-allowed":
      return "This way of signing in isn't turned on for Ynotlist yet.";
    default:
      return "That didn't work. Try again.";
  }
}

/** Sign in, sign up and password reset. Shown on every page until someone is signed in. */
export function SignIn() {
  const { signInWithGoogle, signInWithEmail, signUpWithEmail, resetPassword, redirectError } = useAuth();
  const [mode, setMode] = useState<Mode>("signIn");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(redirectError ? errorText(redirectError) : "");
  // Back from Google with an error, after signing in without a popup.
  // It can arrive after this screen shows.
  const [shownRedirectError, setShownRedirectError] = useState(redirectError);
  if (redirectError !== shownRedirectError) {
    setShownRedirectError(redirectError);
    if (redirectError) setError(errorText(redirectError));
  }
  const [sentTo, setSentTo] = useState("");
  const [inApp] = useState(isInAppBrowser);
  const text = TEXT[mode];

  function switchTo(next: Mode) {
    setMode(next);
    setPassword("");
    setShowPassword(false);
    setError("");
    setSentTo("");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const address = email.trim();
    setError("");
    setSentTo("");
    setBusy(true);
    try {
      // Once signed in, the app replaces this screen.
      if (mode === "signIn") await signInWithEmail(address, password);
      else if (mode === "signUp") await signUpWithEmail(address, password);
      else {
        await resetPassword(address);
        setSentTo(address);
      }
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-8 px-6 py-12">
      <CardFan className="w-64 sm:w-80" />
      <div className="text-center">
        <h1>
          <Wordmark className="text-6xl sm:text-7xl" />
        </h1>
        <p className="mt-3 text-muted">Every card you want, and how many you still need.</p>
      </div>

      <div className="flex w-full max-w-sm flex-col gap-4">
        <h2 className="text-lg font-bold">{text.title}</h2>

        {mode !== "reset" && (
          <>
            <button
              type="button"
              // Not disabled while the Google window is open, in case it gets lost behind this one.
              onClick={() => {
                setError("");
                signInWithGoogle().catch((err) => setError(errorText(err)));
              }}
              className="btn btn-quiet min-h-11 w-full"
            >
              {mode === "signUp" ? "Sign up with Google" : "Sign in with Google"}
            </button>
            {inApp && (
              <p className="text-sm text-muted">
                Google may not work inside this app. If it doesn&apos;t, open this page in Chrome or Safari, or use your
                email.
              </p>
            )}
            <div className="flex items-center gap-3 text-sm text-muted before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">
              or
            </div>
          </>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <label className="text-sm font-semibold">
            Email
            <input
              type="email"
              name="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete={mode === "signUp" ? "email" : "username"}
              className="field mt-1 min-h-11 font-normal"
            />
          </label>
          {mode !== "reset" && (
            <div className="text-sm">
              <div className="flex items-baseline justify-between">
                <label htmlFor="password" className="font-semibold">
                  Password
                </label>
                <button
                  type="button"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  onClick={() => setShowPassword((s) => !s)}
                  className="press rounded-sm px-1 py-1 text-muted hover:text-text"
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
              <input
                id="password"
                type={showPassword ? "text" : "password"}
                name="password"
                required
                // Only for new passwords, so an older short one can still sign in.
                minLength={mode === "signUp" ? MIN_PASSWORD : undefined}
                aria-describedby={mode === "signUp" ? "password-note" : undefined}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={mode === "signUp" ? "new-password" : "current-password"}
                autoCapitalize="none"
                spellCheck={false}
                className="field mt-1 min-h-11"
              />
              {mode === "signUp" && (
                <p id="password-note" className="mt-1 text-muted">
                  At least {MIN_PASSWORD} characters.
                </p>
              )}
            </div>
          )}

          <p role="alert" className="text-sm text-loss empty:hidden">
            {error}
          </p>
          <p role="status" className="text-sm text-gain empty:hidden">
            {sentTo && `If ${sentTo} has an account, a reset link is on its way. Check your spam folder too.`}
          </p>
          <button type="submit" disabled={busy} aria-busy={busy} className="btn btn-primary min-h-11 w-full">
            {busy ? text.busy : text.submit}
          </button>
        </form>

        <div className="flex flex-col items-center text-sm">
          {mode === "signIn" && (
            <>
              <button type="button" onClick={() => switchTo("reset")} className="btn btn-bare">
                Forgot your password?
              </button>
              <button type="button" onClick={() => switchTo("signUp")} className="btn btn-bare">
                New here? Create an account
              </button>
            </>
          )}
          {mode === "signUp" && (
            <button type="button" onClick={() => switchTo("signIn")} className="btn btn-bare">
              Already have an account? Sign in
            </button>
          )}
          {mode === "reset" && (
            <button type="button" onClick={() => switchTo("signIn")} className="btn btn-bare">
              Back to sign in
            </button>
          )}
        </div>
      </div>
    </main>
  );
}
