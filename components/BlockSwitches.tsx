"use client";

import { BLOCK_1_TEXT, BLOCK_2_TEXT } from "@/lib/blocks";
import { Switch } from "./ui/Switch";

interface BlockSwitchesProps {
  excludeBlock1: boolean;
  excludeBlock2: boolean;
  onToggleBlock1: () => void;
  onToggleBlock2: () => void;
}

/** Off = those sets are in the list. On hides them, same as in Settings. */
function BlockSwitch({
  label,
  sets,
  hidden,
  onToggle,
}: {
  label: string;
  sets: string;
  hidden: boolean;
  onToggle: () => void;
}) {
  return (
    <Switch
      label={label}
      ariaLabel={`Hide ${label} sets (${sets})`}
      title={`${label}: ${sets}`}
      checked={hidden}
      onToggle={onToggle}
      stateText={hidden ? "Hidden" : "Shown"}
    />
  );
}

export function BlockSwitches({ excludeBlock1, excludeBlock2, onToggleBlock1, onToggleBlock2 }: BlockSwitchesProps) {
  return (
    <div role="group" aria-label="Older sets" className="-mx-2 flex flex-wrap">
      <BlockSwitch label="Block 1" sets={BLOCK_1_TEXT} hidden={excludeBlock1} onToggle={onToggleBlock1} />
      <BlockSwitch
        label="Block 2"
        sets={BLOCK_2_TEXT}
        hidden={excludeBlock2}
        onToggle={onToggleBlock2}
      />
    </div>
  );
}
