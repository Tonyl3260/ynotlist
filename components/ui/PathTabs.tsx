"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { PillTabs, type PillTab } from "./PillTabs";

export interface PathTab<T extends string> extends PillTab<T> {
  path: string;
}

/** Set when a tab was picked, so the page it opens can keep the keyboard on it. */
let pickedTab = false;

/** Tabs that each have their own address. */
export function PathTabs<T extends string>({
  label,
  value,
  options,
  panelId,
}: {
  label: string;
  value: T;
  options: PathTab<T>[];
  /** Different for each tab, since Next keeps visited pages mounted. */
  panelId: string;
}) {
  const router = useRouter();

  useEffect(() => {
    for (const o of options) if (o.value !== value) router.prefetch(o.path);
  }, [router, options, value]);
  useEffect(() => {
    if (pickedTab) document.getElementById(`${panelId}-${value}`)?.focus({ preventScroll: true });
    pickedTab = false;
  }, [panelId, value]);

  return (
    <div className="mb-3 mt-1 flex">
      <PillTabs
        label={label}
        value={value}
        options={options}
        onChange={(next) => {
          if (next === value) return;
          pickedTab = true;
          router.push(options.find((o) => o.value === next)!.path);
        }}
        panelId={panelId}
        className="max-sm:w-full"
      />
    </div>
  );
}
