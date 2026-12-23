"use client";

import { FirebaseError } from "firebase/app";
import { useState } from "react";
import { BLOCK_1_TEXT, BLOCK_2_TEXT, type BlockSettings } from "@/lib/blocks";
import { useProfile } from "@/lib/profile-context";
import { clearStoredBlockSettings, isSameBlocks } from "@/lib/use-block-settings";
import {
  isValidUsername,
  MAX_USERNAME,
  normalizeUsername,
  USERNAME_HINT,
  UsernameTakenError,
} from "@/lib/username";
import { EmptyState } from "./CardGrid";
import { EmailSettings } from "./EmailSettings";
import { InstallSettings } from "./InstallApp";
import { Loader } from "./Loader";
import { PageHeader } from "./PageHeader";
import { ProfilePicture } from "./ProfilePicture";
import { ShareSettings } from "./ShareSettings";
import { InfoTip } from "./ui/InfoTip";
import { Switch } from "./ui/Switch";

const MAX_NAME = 40;

export default function SettingsPage() {
  const { status, blockDefaults } = useProfile();
  return (
    <>
      <PageHeader title="Settings" stats={[]} />
      {status === "error" ? (
        <EmptyState
          title="Your settings didn't load"
          action={
            <button type="button" onClick={() => window.location.reload()} className="btn btn-primary">
              Reload
            </button>
          }
        >
          Check your connection, then reload the page. Your cards aren&apos;t affected.
        </EmptyState>
      ) : blockDefaults ? (
        <div className="flex max-w-md flex-col gap-6 pt-2">
          <ProfilePicture />
          <SettingsForm savedBlocks={blockDefaults} />
          <EmailSettings />
          <ShareSettings />
          <InstallSettings />
        </div>
      ) : (
        <Loader />
      )}
    </>
  );
}

function SettingsForm({ savedBlocks }: { savedBlocks: BlockSettings }) {
  const profile = useProfile();
  const [displayName, setDisplayName] = useState(profile.displayName);
  // Null until edited, so a username claimed while this is open still shows.
  const [usernameDraft, setUsernameDraft] = useState<string | null>(null);
  const username = usernameDraft ?? profile.username;
  const [blocks, setBlocks] = useState(savedBlocks);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [usernameError, setUsernameError] = useState("");
  const [saved, setSaved] = useState(false);

  function toggleBlock(key: keyof BlockSettings) {
    setSaved(false);
    setBlocks((b) => ({ ...b, [key]: !b[key] }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const nextName = displayName.trim();
    const nextUsername = normalizeUsername(username);
    setSaved(false);
    setError("");
    setUsernameError("");
    setUsernameDraft(nextUsername);
    if (!isValidUsername(nextUsername)) {
      setUsernameError(`Use ${USERNAME_HINT}`);
      return;
    }
    setSaving(true);
    try {
      // First, so nothing is saved if the username is taken.
      if (!profile.hasUsername || nextUsername !== profile.username) await profile.setUsername(nextUsername);
      await profile.save({ displayName: nextName, ...blocks });
      if (!isSameBlocks(blocks, savedBlocks)) clearStoredBlockSettings();
      setDisplayName(nextName);
      setUsernameDraft(null);
      setSaved(true);
    } catch (err) {
      if (err instanceof UsernameTakenError) setUsernameError(`@${nextUsername} is taken. Try another one.`);
      else if (err instanceof FirebaseError && err.code === "permission-denied")
        setError("The database refused this change. Its rules may be out of date.");
      else setError("Your settings didn't save. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} onChange={() => setSaved(false)} className="flex flex-col gap-6">
      <div className="flex flex-col gap-4">
        <label className="text-sm font-semibold">
          Display name
          <input
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            maxLength={MAX_NAME}
            autoComplete="name"
            placeholder="Your name"
            className="field mt-1 font-normal"
          />
        </label>
        <label className="text-sm font-semibold">
          Username
          <input
            value={username}
            onChange={(e) => {
              setUsernameDraft(e.target.value);
              setUsernameError("");
            }}
            maxLength={MAX_USERNAME + 1}
            aria-invalid={!!usernameError}
            aria-describedby="username-note"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            className="field mt-1 font-normal"
          />
        </label>
        <p id="username-note" role="status" className={`text-sm ${usernameError ? "text-loss" : "text-muted"}`}>
          {usernameError ||
            `Usernames are unique and used in your sharing link, so changing yours changes the link. ${USERNAME_HINT}`}
        </p>
      </div>

      <fieldset>
        <legend className="text-sm font-semibold">Older sets</legend>
        <p className="mt-1 text-sm text-muted">
          What importing to Playset starts with. You can still switch blocks while importing. Other pages always show every set.
        </p>
        <div className="-mx-2 mt-1 flex flex-col items-start">
          <div className="flex items-center">
            <Switch
              label="Block 1"
              ariaLabel="Hide Block 1 sets"
              checked={blocks.excludeBlock1}
              onToggle={() => toggleBlock("excludeBlock1")}
              stateText={blocks.excludeBlock1 ? "Hidden" : "Shown"}
            />
            <InfoTip text={`Block 1: ${BLOCK_1_TEXT}`} />
          </div>
          <div className="flex items-center">
            <Switch
              label="Block 2"
              ariaLabel="Hide Block 2 sets"
              checked={blocks.excludeBlock2}
              onToggle={() => toggleBlock("excludeBlock2")}
              stateText={blocks.excludeBlock2 ? "Hidden" : "Shown"}
            />
            <InfoTip text={`Block 2: ${BLOCK_2_TEXT}`} />
          </div>
        </div>
      </fieldset>

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={saving} aria-busy={saving} className="btn btn-primary">
          {saving ? "Saving…" : "Save"}
        </button>
        <p role="status" className="text-sm text-gain">
          {saved && "Saved"}
        </p>
        <p role="alert" className="text-sm text-loss">
          {error}
        </p>
      </div>
    </form>
  );
}
