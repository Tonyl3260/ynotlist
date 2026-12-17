"use client";

import { useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { useProfile } from "@/lib/profile-context";
import { useToast } from "@/lib/toast-context";
import { Switch } from "./ui/Switch";

/** Whether notifications are emailed too. Saves right away. */
export function EmailSettings() {
  const { user, sendConfirmation } = useAuth();
  const { emailNotifications, save } = useProfile();
  const { showToast } = useToast();
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  if (!user?.email) return null;

  async function confirm() {
    setState("sending");
    try {
      await sendConfirmation();
      setState("sent");
    } catch {
      setState("idle");
      showToast({ message: "The confirmation email didn't send. Wait a minute and try again." });
    }
  }

  return (
    <section aria-labelledby="email" className="border-t border-line pt-6">
      <h2 id="email" className="text-sm font-semibold">
        Email
      </h2>
      <p className="mt-1 text-sm text-muted">Sends your notifications to {user.email}, at most one email a day.</p>
      <div className="-mx-2 mt-1 flex">
        <Switch
          label="Email notifications"
          checked={emailNotifications}
          onToggle={() =>
            void save({ emailNotifications: !emailNotifications }).catch(() =>
              showToast({ message: "Your email setting didn't save. Try again." })
            )
          }
          stateText={emailNotifications ? "On" : "Off"}
        />
      </div>
      {/* Anyone can sign up with someone else's address, so only confirmed ones get email. */}
      {emailNotifications && !user.emailVerified && (
        <div className="mt-2 text-sm">
          {state === "sent" ? (
            <p role="status">Check your inbox and open the link, then reload this page.</p>
          ) : (
            <>
              <p>Confirm this is your email to start getting them.</p>
              <button
                type="button"
                onClick={confirm}
                disabled={state === "sending"}
                aria-busy={state === "sending"}
                className="btn btn-quiet mt-2"
              >
                Send confirmation email
              </button>
            </>
          )}
        </div>
      )}
    </section>
  );
}
