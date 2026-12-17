"use client";

import { useState } from "react";
import { DEFAULT_BLOCK_SETTINGS, type BlockSettings } from "./blocks";
import { useProfile } from "./profile-context";

type Place = "catalog" | "import";

/** A page's own choice, and the default from Settings it was made against. */
type StoredSettings = BlockSettings & { basis?: BlockSettings };

const STORAGE_KEYS: Record<Place, string> = {
  catalog: "ynotlist:catalog-blocks",
  import: "ynotlist:import-blocks",
};

function readStoredSettings(place: Place): StoredSettings | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS[place]);
    if (raw) return { ...DEFAULT_BLOCK_SETTINGS, ...JSON.parse(raw) };
  } catch {
    // Ignore malformed/unavailable storage — fall back to defaults.
  }
  return null;
}

/** Makes every page start from the default again, after it's changed in Settings. */
export function clearStoredBlockSettings() {
  try {
    for (const key of Object.values(STORAGE_KEYS)) localStorage.removeItem(key);
  } catch {
    // Storage unavailable, so there was nothing stored.
  }
}

export const isSameBlocks = (a: BlockSettings, b: BlockSettings) =>
  a.excludeBlock1 === b.excludeBlock1 && a.excludeBlock2 === b.excludeBlock2;

/**
 * Exclude Block 1/2 setting. Starts from the default in Settings; switching
 * it on a page is remembered in localStorage, separately for the Catalog and
 * for importing to Missing Playables, until that default changes (on any
 * device). Call this once per page (not inside the toggle button itself) so
 * every consumer on that page re-renders from the same state.
 */
export function useBlockSettings(place: Place) {
  const { blockDefaults } = useProfile();
  const [stored, setStored] = useState(() => readStoredSettings(place));

  const basis = stored?.basis ?? DEFAULT_BLOCK_SETTINGS;
  const usesStored = stored !== null && (blockDefaults === null || isSameBlocks(basis, blockDefaults));
  const { excludeBlock1, excludeBlock2 } = usesStored ? stored : (blockDefaults ?? DEFAULT_BLOCK_SETTINGS);

  function update(next: Partial<BlockSettings>) {
    const merged = { excludeBlock1, excludeBlock2, ...next, basis: blockDefaults ?? basis };
    setStored(merged);
    try {
      localStorage.setItem(STORAGE_KEYS[place], JSON.stringify(merged));
    } catch {
      // Ignore storage write failures (e.g. private browsing) — state
      // still updates for this session.
    }
  }

  return {
    excludeBlock1,
    excludeBlock2,
    toggleBlock1: () => update({ excludeBlock1: !excludeBlock1 }),
    toggleBlock2: () => update({ excludeBlock2: !excludeBlock2 }),
  };
}
