"use client";

import { doc, onSnapshot, setDoc, writeBatch } from "firebase/firestore";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useAuth } from "./auth-context";
import { DEFAULT_BLOCK_SETTINGS, type BlockSettings } from "./blocks";
import { db } from "./firebase";
import { DEFAULT_SHARE_LISTS, sharedDoc, type ShareLists } from "./share";
import { changeUsername, claimFirstUsername } from "./username";

/** Saved at users/{uid}/settings/profile. An empty display name means "use the default". */
interface SavedProfile extends Partial<BlockSettings> {
  displayName?: string;
  /** The username, once it's claimed as theirs (see lib/username.ts). */
  handle?: string;
  /** From before usernames were unique. Only a suggestion for the first handle. */
  username?: string;
  /** A picture the user picked, as a data URL. Empty uses the Google photo. */
  photo?: string;
  sharing?: boolean;
  shareLists?: ShareLists;
  /** On unless it's false. Read by scripts/send-notifications.ts. */
  emailNotifications?: boolean;
}

type ProfileChanges = Omit<SavedProfile, "handle" | "username" | "sharing">;

interface ProfileContextValue {
  displayName: string;
  username: string;
  /** False until the username is claimed. Sharing needs that. */
  hasUsername: boolean;
  photoUrl: string | null;
  /** The picture was picked in Settings, so it can be removed. */
  hasOwnPhoto: boolean;
  /** ID of the public page: the username, or null while sharing is off. */
  shareId: string | null;
  shareLists: ShareLists;
  emailNotifications: boolean;
  status: "loading" | "ready" | "error";
  /** Which blocks start out hidden. Null until the profile has loaded. */
  blockDefaults: BlockSettings | null;
  /** Changes only the fields given. */
  save: (changes: ProfileChanges) => Promise<void>;
  /** Throws UsernameTakenError if someone else has it. */
  setUsername: (name: string) => Promise<void>;
  /** Off deletes the public page. */
  setSharing: (on: boolean) => Promise<void>;
}

const ProfileContext = createContext<ProfileContextValue | undefined>(undefined);

const profileDoc = (uid: string) => doc(db, "users", uid, "settings", "profile");

export function ProfileProvider({ uid, children }: { uid: string; children: ReactNode }) {
  const { user } = useAuth();
  const [saved, setSaved] = useState<SavedProfile>({});
  const [status, setStatus] = useState<ProfileContextValue["status"]>("loading");

  useEffect(
    () =>
      onSnapshot(
        profileDoc(uid),
        (snapshot) => {
          setSaved((snapshot.data() as SavedProfile | undefined) ?? {});
          setStatus("ready");
        },
        () => setStatus("error")
      ),
    [uid]
  );

  const save = useCallback(
    (changes: ProfileChanges) => setDoc(profileDoc(uid), changes, { merge: true }),
    [uid]
  );

  const setUsername = useCallback((name: string) => changeUsername(uid, name), [uid]);

  const handle = saved.handle || null;
  const shareId = saved.sharing ? handle : null;
  const setSharing = useCallback(
    async (on: boolean) => {
      // Together, so sharing never looks off while the page is still up.
      const batch = writeBatch(db);
      if (!on && handle) batch.delete(sharedDoc(handle));
      batch.set(profileDoc(uid), { sharing: on }, { merge: true });
      await batch.commit();
    },
    [uid, handle]
  );

  const emailName = user?.email?.split("@")[0] || "user";
  const username = handle ?? (saved.username || emailName);

  // Everyone gets a unique username, the first time they open the app.
  const triedClaim = useRef(false);
  useEffect(() => {
    if (status !== "ready" || handle || triedClaim.current) return;
    triedClaim.current = true;
    // If it fails (e.g. offline), the next visit tries again, and Settings can set one.
    claimFirstUsername(uid, username).catch(() => {});
  }, [uid, status, handle, username]);

  const displayName = saved.displayName || user?.displayName || emailName;
  const photoUrl = saved.photo || user?.photoURL || null;
  const value = useMemo<ProfileContextValue>(
    () => ({
      displayName,
      username,
      hasUsername: handle !== null,
      photoUrl,
      hasOwnPhoto: !!saved.photo,
      shareId,
      shareLists: saved.shareLists ?? DEFAULT_SHARE_LISTS,
      emailNotifications: saved.emailNotifications !== false,
      status,
      blockDefaults:
        status === "ready"
          ? {
              excludeBlock1: saved.excludeBlock1 ?? DEFAULT_BLOCK_SETTINGS.excludeBlock1,
              excludeBlock2: saved.excludeBlock2 ?? DEFAULT_BLOCK_SETTINGS.excludeBlock2,
            }
          : null,
      save,
      setUsername,
      setSharing,
    }),
    [displayName, username, handle, photoUrl, shareId, status, saved, save, setUsername, setSharing]
  );

  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>;
}

export function useProfile(): ProfileContextValue {
  const ctx = useContext(ProfileContext);
  if (!ctx) throw new Error("useProfile must be used within ProfileProvider");
  return ctx;
}
