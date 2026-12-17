"use client";

import { useCallback, useRef, useState } from "react";
import { Floating } from "./Floating";
import { Icon } from "./icons";

/** An (i) that shows a short note on hover, keyboard focus or tap. */
export function InfoTip({ text }: { text: string }) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const show = () => setOpen(true);
  const close = useCallback(() => setOpen(false), []);

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-label={text}
        onPointerEnter={(e) => e.pointerType === "mouse" && show()}
        onPointerLeave={(e) => e.pointerType === "mouse" && close()}
        onFocus={show}
        onBlur={close}
        onClick={show}
        onKeyDown={(e) => e.key === "Escape" && close()}
        className="btn btn-bare btn-icon"
      >
        <Icon name="info" className="h-4 w-4" />
      </button>
      {open && (
        <Floating anchorRef={buttonRef} onClose={close} className="max-w-64 px-3! py-2! text-sm">
          {/* The button's label already says this to screen readers. */}
          <p aria-hidden="true">{text}</p>
        </Floating>
      )}
    </>
  );
}
