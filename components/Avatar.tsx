"use client";

import { useState } from "react";

/** Google photo, or the person's initial if there's none or it doesn't load. Fills its parent. */
export function Avatar({ name, photoUrl }: { name: string; photoUrl: string | null }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  if (photoUrl && photoUrl !== failedUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={photoUrl}
        alt=""
        // Google refuses some photo requests that say which site they come from.
        referrerPolicy="no-referrer"
        onError={() => setFailedUrl(photoUrl)}
        className="h-full w-full rounded-full bg-raised object-cover"
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className="flex h-full w-full items-center justify-center rounded-full border border-line bg-raised text-base font-bold leading-none"
    >
      {([...name.trim()][0] ?? "?").toUpperCase()}
    </span>
  );
}
