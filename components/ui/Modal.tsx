"use client";

import { useCallback, useId, useLayoutEffect, useRef, type ReactNode } from "react";
import { ToastViewport } from "@/lib/toast-context";
import { Icon } from "./icons";

interface ModalProps {
  title: ReactNode;
  /** Short line under the title. */
  description?: ReactNode;
  /** Pinned below the scrolling body. As a function, gets a `close` that plays the exit animation. */
  footer?: ReactNode | ((close: () => void) => ReactNode);
  /** Tailwind max-width class for desktop. */
  width?: string;
  /** Opens down the right side on desktop, instead of centered. */
  side?: boolean;
  onClose: () => void;
  children: ReactNode;
}

/**
 * The app's one dialog. Built on <dialog>, which traps focus, makes the page
 * behind it inert, and gives focus back on close. Centered on desktop
 * (or down the right side, with `side`), a bottom sheet on phones. Closes on Esc, the X, or a click outside.
 */
export function Modal({
  title,
  description,
  footer,
  width = "sm:max-w-lg",
  side = false,
  onClose,
  children,
}: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    // Runs before the node is removed, so the browser can restore focus.
    return () => dialog.close();
  }, []);

  const requestClose = useCallback(() => {
    const dialog = ref.current;
    if (!dialog || dialog.dataset.closing !== undefined) return;
    dialog.dataset.closing = "";
    const animations = dialog.getAnimations();
    Promise.allSettled(animations.map((a) => a.finished)).then(onClose);
  }, [onClose]);

  // A press that starts inside (e.g. selecting text) and ends on the
  // backdrop must not close it.
  const pressedBackdrop = useRef(false);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      className={`dialog ${side ? "dialog-side" : ""} ${width}`}
      onCancel={(e) => {
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        requestClose();
      }}
      onClose={(e) => {
        // The browser may close it on a second Esc without asking first.
        if (e.target === e.currentTarget && !e.currentTarget.open) onClose();
      }}
      onPointerDown={(e) => {
        pressedBackdrop.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && pressedBackdrop.current) requestClose();
      }}
    >
      <header className="flex items-start gap-3 px-5 pb-3 pt-4">
        <div className="min-w-0 flex-1">
          <h2 id={titleId} className="text-xl font-bold leading-tight">
            {title}
          </h2>
          {description && <p className="mt-1 text-sm text-muted">{description}</p>}
        </div>
        <button type="button" onClick={requestClose} aria-label="Close" className="btn btn-bare btn-icon -mr-2">
          <Icon name="close" />
        </button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5">{children}</div>
      {footer && (
        <footer className="border-t border-line bg-surface px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {typeof footer === "function" ? <FooterSlot render={footer} close={requestClose} /> : footer}
        </footer>
      )}
      <ToastViewport inDialog />
    </dialog>
  );
}

function FooterSlot({ render, close }: { render: (close: () => void) => ReactNode; close: () => void }) {
  return render(close);
}
