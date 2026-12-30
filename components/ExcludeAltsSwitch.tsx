"use client";

import { useCollection } from "@/lib/collection-context";
import { Switch } from "./ui/Switch";

export const EXCLUDE_ALTS_HINT =
  "When on, alt art and SP copies you get from your Wishlist don't lower how many copies your Playset list needs.";

/** The shared setting, shown on Playset and in its popouts. `quiet` is the popout's plain style. */
export function ExcludeAltsSwitch({ quiet }: { quiet?: boolean }) {
  const { excludeAlts, setExcludeAlts } = useCollection();
  return (
    <Switch
      label="Exclude alts"
      ariaLabel="Exclude alt art and SP from playsets"
      title={EXCLUDE_ALTS_HINT}
      checked={excludeAlts}
      onToggle={() => setExcludeAlts(!excludeAlts)}
      stateText={quiet ? undefined : excludeAlts ? "On" : "Off"}
      quiet={quiet}
    />
  );
}
