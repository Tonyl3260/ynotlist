"use client";

import { useEffect, useState } from "react";
import { useProfile } from "@/lib/profile-context";
import { SHARE_LISTS, shareUrl } from "@/lib/share";
import { useToast } from "@/lib/toast-context";
import { IconSwap } from "./ui/icons";
import { Switch } from "./ui/Switch";

/** The sharing link and what's on it. Every change here saves right away. */
export function ShareSettings() {
  const { username, hasUsername, shareId, shareLists, setSharing, save } = useProfile();
  const { showToast } = useToast();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  const orWarn = (change: Promise<void>) =>
    void change.catch(() => showToast({ message: "Your sharing settings didn't save. Try again." }));

  async function copy(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      showToast({ message: "Couldn't copy. Select the link and copy it yourself." });
    }
  }

  return (
    <section aria-labelledby="sharing" className="border-t border-line pt-6">
      <h2 id="sharing" className="text-sm font-semibold">
        Sharing link
      </h2>
      <p className="mt-1 text-sm text-muted">
        Anyone with the link can see your name, username, picture and the lists you choose, without signing in. Notes
        and pasted photos are never shared. The link uses your username, so people who know it can find your page.
      </p>
      {hasUsername ? (
        <div className="-mx-2 mt-1 flex flex-col items-start">
          <Switch
            label={`Share as @${username}`}
            checked={!!shareId}
            onToggle={() => orWarn(setSharing(!shareId))}
            stateText={shareId ? "On" : "Off"}
          />
        </div>
      ) : (
        <p className="mt-2 text-sm">To share, first save a username above.</p>
      )}
      {shareId && (
        <>
          <div className="mt-2 flex gap-2">
            <input
              readOnly
              value={shareUrl(shareId)}
              aria-label="Sharing link"
              onFocus={(e) => e.currentTarget.select()}
              className="field min-w-0 flex-1"
            />
            <button
              type="button"
              onClick={() => copy(shareUrl(shareId))}
              className={`btn btn-primary ${copied ? "pulse" : ""}`}
            >
              <IconSwap off="copy" on="check" isOn={copied} className="h-4 w-4" />
              {/* Both labels take up the space, so the button keeps its width. */}
              <span className="grid">
                <span className={`[grid-area:1/1] ${copied ? "invisible" : ""}`}>Copy link</span>
                <span className={`[grid-area:1/1] ${copied ? "" : "invisible"}`}>Copied</span>
              </span>
            </button>
            <a href={shareUrl(shareId)} target="_blank" rel="noopener" className="btn btn-quiet">
              Open
            </a>
          </div>
          <div role="group" aria-label="Shared lists" className="-mx-2 mt-3 flex flex-col items-start">
            {SHARE_LISTS.map(({ id, label }) => (
              <Switch
                key={id}
                label={label}
                ariaLabel={`Share ${label}`}
                checked={shareLists[id]}
                onToggle={() => orWarn(save({ shareLists: { ...shareLists, [id]: !shareLists[id] } }))}
                stateText={shareLists[id] ? "Shared" : "Private"}
              />
            ))}
          </div>
          <p className="mt-1 text-sm text-muted">
            The page updates a few seconds after you change something. Turning sharing off takes it down until you turn
            it on again.
          </p>
        </>
      )}
    </section>
  );
}
