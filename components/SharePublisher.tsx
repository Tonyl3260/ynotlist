"use client";

import { useEffect, useRef } from "react";
import { useCollection } from "@/lib/collection-context";
import { useProfile } from "@/lib/profile-context";
import { buildSharedLists, publishShared, type SharedProfile } from "@/lib/share";
import { useToast } from "@/lib/toast-context";

// Several quick changes become one write.
const WAIT_MS = 1500;

/** While sharing is on, keeps the public copy up to date with the user's cards and profile. */
export function SharePublisher() {
  const { uid, cards, loading, error } = useCollection();
  const { displayName, username, photoUrl, shareId, shareLists } = useProfile();
  const { showToast } = useToast();
  const published = useRef("");
  const isReady = !loading && !error;

  useEffect(() => {
    if (!shareId || !isReady) return;
    const timer = setTimeout(() => {
      const profile: SharedProfile = {
        uid,
        displayName,
        username,
        photoUrl,
        lists: buildSharedLists(cards, shareLists),
      };
      const version = shareId + JSON.stringify(profile);
      if (version === published.current) return;
      published.current = version;
      publishShared(shareId, profile).catch(() => {
        published.current = "";
        showToast({ message: "Your shared page didn't update. It will try again after your next change." });
      });
    }, WAIT_MS);
    return () => clearTimeout(timer);
  }, [uid, cards, isReady, displayName, username, photoUrl, shareId, shareLists, showToast]);

  return null;
}
