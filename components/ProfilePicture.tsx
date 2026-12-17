"use client";

import { useRef, useState } from "react";
import { compressAvatar } from "@/lib/image";
import { useProfile } from "@/lib/profile-context";
import { Avatar } from "./Avatar";

/** Changes the profile picture. Saves as soon as one is picked. */
export function ProfilePicture() {
  const { displayName, photoUrl, hasOwnPhoto, save } = useProfile();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function change(file: File | null) {
    setBusy(true);
    setError("");
    try {
      let photo = "";
      if (file) {
        try {
          photo = await compressAvatar(file);
        } catch {
          setError("That file couldn't be read as a picture. Try a JPG or PNG.");
          return;
        }
      }
      await save({ photo });
    } catch {
      setError("Your picture didn't save. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-label="Profile picture">
      <div className="flex items-center gap-4">
        <span className="h-20 w-20 shrink-0">
          <Avatar name={displayName} photoUrl={photoUrl} />
        </span>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={busy}
            aria-busy={busy}
            className="btn btn-quiet"
          >
            Change picture
          </button>
          {hasOwnPhoto && (
            <button type="button" onClick={() => change(null)} disabled={busy} className="btn btn-danger-quiet">
              Remove
            </button>
          )}
        </div>
      </div>
      <p role="alert" className="mt-1 text-sm text-ribbon">
        {error}
      </p>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void change(file);
        }}
      />
    </section>
  );
}
