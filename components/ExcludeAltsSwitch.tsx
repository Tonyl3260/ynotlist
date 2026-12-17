"use client";

import { useCollection } from "@/lib/collection-context";
import { Switch } from "./ui/Switch";

export const EXCLUDE_ALTS_HINT =
  "When on, alt art and SP copies you get from your Wishlist don't lower how many copies Missing Playables needs.";

/** The shared setting, shown on Missing Playables and in its popouts. */
export function ExcludeAltsSwitch() {
  const { excludeAlts, setExcludeAlts } = useCollection();
  return (
    <Switch
      label="Exclude alts"
      ariaLabel="Exclude alt art and SP from playsets"
      title={EXCLUDE_ALTS_HINT}
      checked={excludeAlts}
      onToggle={() => setExcludeAlts(!excludeAlts)}
      stateText={excludeAlts ? "On" : "Off"}
    />
  );
}
