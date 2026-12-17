"use client";

import { useCallback, useState } from "react";
import { formatMoney } from "./tcgplayer";

const HIDE_KEY = "ynotlist:hide-amounts";
const MASK = "••••";

function readHidden(): boolean {
  try {
    return localStorage.getItem(HIDE_KEY) === "true";
  } catch {
    return false;
  }
}

export interface Amounts {
  hidden: boolean;
  /** "$4.41", or dots while amounts are hidden. */
  money: (amount: number) => string;
  /** "+$4.41" or "-$4.41". */
  signed: (amount: number) => string;
}

/** For pages with no eye button. */
export const VISIBLE_AMOUNTS: Amounts = { hidden: false, money: formatMoney, signed: signedMoney };

/** Dollar amounts on the Portfolio page, which the eye button hides. Remembered on this device. */
export function useAmounts(): Amounts & { toggle: () => void } {
  const [hidden, setHidden] = useState(readHidden);
  const toggle = useCallback(() => {
    setHidden(!hidden);
    try {
      localStorage.setItem(HIDE_KEY, String(!hidden));
    } catch {
      // Storage unavailable (e.g. private browsing): it still applies for this visit.
    }
  }, [hidden]);
  const money = (amount: number) => (hidden ? MASK : formatMoney(amount));
  return { hidden, toggle, money, signed: (amount) => (hidden ? MASK : signedMoney(amount)) };
}

export function signedMoney(amount: number): string {
  // Rounded first, so a fraction of a cent doesn't show as "-$0.00".
  const cents = Math.round(amount * 100);
  return `${cents > 0 ? "+" : cents < 0 ? "-" : ""}${formatMoney(Math.abs(cents) / 100)}`;
}

export const signedPercent = (percent: number): string => {
  const rounded = Math.round(percent * 10) / 10;
  return `${rounded > 0 ? "+" : rounded < 0 ? "-" : ""}${Math.abs(rounded).toFixed(1)}%`;
};

/** Green up, red down. The sign says it too, so it doesn't rely on color. */
export const changeTone = (amount: number): string => {
  const cents = Math.round(amount * 100);
  return cents > 0 ? "text-gain" : cents < 0 ? "text-loss" : "text-muted";
};

/** "Dec 16, 2026" for a YYYY-MM-DD date. */
export const formatDate = (date: string): string =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
