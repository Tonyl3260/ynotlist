"use client";

import { useState } from "react";
import { DEFAULT_BLOCK_SETTINGS, type BlockSettings } from "./blocks";
import { useProfile } from "./profile-context";

/** The choice made when importing, and the default from Settings it was made against. */
type StoredSettings = BlockSettings & { basis?: BlockSettings };

const STORAGE_KEY = "ynotlist:import-blocks";

function readStoredSettings(): StoredSettings | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return { ...DEFAULT_BLOCK_SETTINGS, ...JSON.parse(raw) };
  } catch {
    // Ignore malformed/unavailable storage — fall back to defaults.
  }
  return null;
}

/** Makes importing start from the default again, after it's changed in Settings. */
export function clearStoredBlockSettings() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage unavailable, so there was nothing stored.
  }
}

export const isSameBlocks = (a: BlockSettings, b: BlockSettings) =>
  a.excludeBlock1 === b.excludeBlock1 && a.excludeBlock2 === b.excludeBlock2;

/**
 * Which blocks importing to Missing Playables leaves out. Starts from the
 * default in Settings; switching it while importing is remembered in
 * localStorage until that default changes (on any device). Call this once,
 * not inside the switches, so everything re-renders from the same state.
 */
export function useBlockSettings() {
  const { blockDefaults } = useProfile();
  const [stored, setStored] = useState(readStoredSettings);

  const basis = stored?.basis ?? DEFAULT_BLOCK_SETTINGS;
  const usesStored = stored !== null && (blockDefaults === null || isSameBlocks(basis, blockDefaults));
  const { excludeBlock1, excludeBlock2 } = usesStored ? stored : (blockDefaults ?? DEFAULT_BLOCK_SETTINGS);

  function update(next: Partial<BlockSettings>) {
    const merged = { excludeBlock1, excludeBlock2, ...next, basis: blockDefaults ?? basis };
    setStored(merged);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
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
