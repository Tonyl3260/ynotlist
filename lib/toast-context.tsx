"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { PlaysetMeter } from "@/components/PlaysetMeter";

interface Toast {
  id: number;
  message: string;
  /** Shows the playset meter filling up. */
  celebrate?: boolean;
  actionLabel?: string;
  onAction?: () => void;
}

interface ToastContextValue {
  toasts: Toast[];
  dismiss: (id: number) => void;
  showToast: (toast: Omit<Toast, "id">) => void;
}

const ToastContext = createContext<ToastContextValue | undefined>(undefined);

const AUTO_DISMISS_MS = 7000;
const MAX_VISIBLE = 3;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(0);

  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (toast: Omit<Toast, "id">) => {
      const id = nextId.current++;
      setToasts((prev) => [...prev, { ...toast, id }].slice(-MAX_VISIBLE));
      setTimeout(() => dismiss(id), AUTO_DISMISS_MS);
    },
    [dismiss]
  );

  const value = useMemo(() => ({ toasts, dismiss, showToast }), [toasts, dismiss, showToast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <ToastViewport />
    </ToastContext.Provider>
  );
}

/**
 * Where toasts show. Open dialogs block everything behind them, so each one
 * has its own viewport to keep Undo clickable.
 */
export function ToastViewport({ inDialog = false }: { inDialog?: boolean }) {
  const { toasts, dismiss } = useToastContext();
  return (
    <div
      role="status"
      aria-live="polite"
      className={`pointer-events-none fixed inset-x-0 z-40 flex flex-col items-center gap-2 px-3 ${
        inDialog ? "top-3" : "bottom-[calc(4.5rem+env(safe-area-inset-bottom))] sm:bottom-6"
      }`}
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          className="pointer-events-auto w-full max-w-md animate-toast-in overflow-hidden rounded-xl border border-line-strong bg-raised shadow-2xl sm:w-auto sm:min-w-80"
        >
          <div className="flex items-center gap-3 py-1.5 pl-4 pr-1.5 text-sm">
            <span className="min-w-0 flex-1 py-1.5">{t.message}</span>
            {t.actionLabel && (
              <button
                type="button"
                onClick={() => {
                  t.onAction?.();
                  dismiss(t.id);
                }}
                className="btn text-straw hover:bg-hover"
              >
                {t.actionLabel}
              </button>
            )}
          </div>
          {t.celebrate && <PlaysetMeter owned={4} total={4} celebrate />}
        </div>
      ))}
    </div>
  );
}

function useToastContext(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used within ToastProvider");
  return ctx;
}

export function useToast(): Pick<ToastContextValue, "showToast"> {
  return useToastContext();
}
