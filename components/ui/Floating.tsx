"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, type ReactNode, type RefObject } from "react";

interface FloatingProps {
  anchorRef: RefObject<HTMLElement | null>;
  onClose: () => void;
  /** "side" opens beside the anchor, for submenus. */
  align?: "start" | "end" | "side";
  /** Stays open and moves with the button when the page scrolls, instead of closing. */
  followsAnchor?: boolean;
  /** In pixels. Taller panels scroll. */
  maxHeight?: number;
  className?: string;
  children: ReactNode;
}

const GAP = 6;
const EDGE = 8;

/**
 * A panel anchored to a button, for dropdowns and menus. Uses the browser's
 * top layer, so it's never clipped and works inside dialogs. Opens below
 * its anchor, or above if there's more room. Mount it only while open.
 */
export function Floating({
  anchorRef,
  onClose,
  align = "start",
  followsAnchor = false,
  maxHeight = 384,
  className = "",
  children,
}: FloatingProps) {
  const ref = useRef<HTMLDivElement>(null);

  const place = useCallback(() => {
    const panel = ref.current!;
    const anchor = anchorRef.current!.getBoundingClientRect();
    if (align === "side") {
      const { offsetWidth: width, offsetHeight: height } = panel;
      const fitsLeft = anchor.left - GAP - width >= EDGE;
      panel.style.left = `${fitsLeft ? anchor.left - GAP - width : anchor.right + GAP}px`;
      panel.style.top = `${Math.max(EDGE, Math.min(anchor.top, window.innerHeight - height - EDGE))}px`;
      panel.style.transformOrigin = `top ${fitsLeft ? "right" : "left"}`;
      return;
    }
    panel.style.minWidth = `${anchor.width}px`;
    const below = window.innerHeight - anchor.bottom - GAP - EDGE;
    const above = anchor.top - GAP - EDGE;
    const opensUp = panel.scrollHeight > below && above > below;
    panel.style.maxHeight = `${Math.min(maxHeight, opensUp ? above : below)}px`;
    const { offsetWidth: width, offsetHeight: height } = panel;
    const left = align === "start" ? anchor.left : anchor.right - width;
    panel.style.left = `${Math.max(EDGE, Math.min(left, window.innerWidth - width - EDGE))}px`;
    panel.style.top = `${opensUp ? anchor.top - GAP - height : anchor.bottom + GAP}px`;
    // Grows from the button it belongs to.
    panel.style.transformOrigin = `${opensUp ? "bottom" : "top"} ${align === "start" ? "left" : "right"}`;
  }, [anchorRef, align, maxHeight]);

  useLayoutEffect(() => {
    const panel = ref.current!;
    if (!panel.matches(":popover-open")) panel.showPopover();
    place();
  }, [place]);

  useEffect(() => {
    function closeIfOutside(e: Event) {
      const target = e.target as Node;
      if (ref.current?.contains(target) || anchorRef.current?.contains(target)) return;
      onClose();
    }
    function handleScroll(e: Event) {
      if (ref.current?.contains(e.target as Node)) return;
      if (followsAnchor) place();
      else onClose();
    }
    document.addEventListener("pointerdown", closeIfOutside, true);
    document.addEventListener("focusin", closeIfOutside);
    window.addEventListener("scroll", handleScroll, true);
    window.addEventListener("resize", onClose);
    return () => {
      document.removeEventListener("pointerdown", closeIfOutside, true);
      document.removeEventListener("focusin", closeIfOutside);
      window.removeEventListener("scroll", handleScroll, true);
      window.removeEventListener("resize", onClose);
    };
  }, [anchorRef, onClose, followsAnchor, place]);

  // Safari doesn't focus a tapped button, but the nearest focusable thing around
  // it. Without tabIndex that's the page, which would close this before the click.
  return (
    <div ref={ref} popover="manual" tabIndex={-1} className={`floating outline-none ${className}`}>
      {children}
    </div>
  );
}
