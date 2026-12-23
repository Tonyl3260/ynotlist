"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Icon } from "@/components/ui/icons";
import { duration } from "./motion";

interface Toast {
  id: number;
  message: string;
  /** A button on the toast, such as Undo. Pressing it closes the toast. */
  action?: { label: string; onAction: () => void };
  leaving?: boolean;
}

interface ToastContextValue {
  toasts: Toast[];
  showToast: (toast: Omit<Toast, "id" | "leaving">) => void;
  dismiss: (id: number) => void;
  /** Timers stop while someone is reading the stack. */
  hold: (held: boolean) => void;
}

const ToastContext = createContext<ToastContextValue | undefined>(undefined);

const AUTO_DISMISS_MS = 7000;
const MAX_VISIBLE = 3;
/** How far a toast is dragged sideways before letting go closes it. */
const SWIPE_PX = 80;
/** Collapsed, each older toast peeks out this far behind the one in front. */
const PEEK_PX = 10;
const GAP_PX = 8;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(0);
  const timers = useRef(new Map<number, { left: number; started: number; timer?: number }>());
  const holds = useRef(0);

  const remove = useCallback((id: number) => {
    timers.current.delete(id);
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const dismiss = useCallback(
    (id: number) => {
      const entry = timers.current.get(id);
      if (entry) window.clearTimeout(entry.timer);
      setToasts((prev) => prev.map((t) => (t.id === id ? { ...t, leaving: true } : t)));
      window.setTimeout(() => remove(id), duration("modal-exit"));
    },
    [remove]
  );

  const run = useCallback(
    (id: number) => {
      const entry = timers.current.get(id);
      if (!entry || holds.current > 0) return;
      const timer = window.setTimeout(() => dismiss(id), entry.left);
      timers.current.set(id, { ...entry, started: Date.now(), timer });
    },
    [dismiss]
  );

  const hold = useCallback(
    (held: boolean) => {
      holds.current = Math.max(0, holds.current + (held ? 1 : -1));
      for (const [id, entry] of [...timers.current]) {
        if (holds.current > 0 && entry.timer !== undefined) {
          window.clearTimeout(entry.timer);
          // At least a second left, so it doesn't vanish the moment it's let go.
          const left = Math.max(1000, entry.left - (Date.now() - entry.started));
          timers.current.set(id, { left, started: entry.started });
        } else if (holds.current === 0 && entry.timer === undefined) run(id);
      }
    },
    [run]
  );

  const showToast = useCallback(
    (toast: Omit<Toast, "id" | "leaving">) => {
      const id = nextId.current++;
      setToasts((prev) => {
        const next = [...prev, { ...toast, id }];
        // The oldest go once there are more than fit, leaving the newest three.
        const live = next.filter((t) => !t.leaving);
        const extra = new Set(live.slice(0, Math.max(0, live.length - MAX_VISIBLE)).map((t) => t.id));
        for (const old of extra) timers.current.delete(old);
        return next.filter((t) => !extra.has(t.id));
      });
      timers.current.set(id, { left: AUTO_DISMISS_MS, started: Date.now() });
      run(id);
    },
    [run]
  );

  useEffect(() => {
    const all = timers.current;
    return () => all.forEach((entry) => window.clearTimeout(entry.timer));
  }, []);

  const value = useMemo(() => ({ toasts, showToast, dismiss, hold }), [toasts, showToast, dismiss, hold]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <ToastViewport />
    </ToastContext.Provider>
  );
}

/**
 * Where toasts show: a stack with the newest in front. Hovering, focusing or
 * tapping it spreads it out and pauses the timers. Open dialogs block
 * everything behind them, so each one has its own viewport.
 */
export function ToastViewport({ inDialog = false }: { inDialog?: boolean }) {
  const { toasts, dismiss, hold } = useToastContext();
  const [expanded, setExpanded] = useState(false);
  const [heights, setHeights] = useState<Record<number, number>>({});
  const ref = useRef<HTMLDivElement>(null);
  const live = toasts.filter((t) => !t.leaving);
  // Folds back up once it's empty, so the next one doesn't arrive spread out.
  if (expanded && live.length === 0) setExpanded(false);
  const isOpen = expanded && live.length > 0;

  // Only this viewport's hover pauses, and only while it's spread out.
  useEffect(() => {
    if (!isOpen) return;
    hold(true);
    return () => hold(false);
  }, [isOpen, hold]);

  // A tap outside folds it back up.
  useEffect(() => {
    if (!isOpen) return;
    const fold = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setExpanded(false);
    };
    document.addEventListener("pointerdown", fold);
    return () => document.removeEventListener("pointerdown", fold);
  }, [isOpen]);

  const measure = useCallback((id: number, height: number) => {
    setHeights((prev) => (prev[id] === height ? prev : { ...prev, [id]: height }));
  }, []);

  // Newest first. Depth 0 is in front; one leaving fades where it is.
  const direction = inDialog ? 1 : -1;
  let total = 0;
  let depth = 0;
  const placed: { toast: Toast; at: number; y: number }[] = [];
  for (const t of [...toasts].reverse()) {
    const at = t.leaving ? depth : depth++;
    placed.push({ toast: t, at, y: isOpen ? total : at * PEEK_PX });
    if (!t.leaving) total += (heights[t.id] ?? 0) + GAP_PX;
  }
  const front = placed.find((p) => !p.toast.leaving);
  const height = isOpen ? Math.max(0, total - GAP_PX) : front ? (heights[front.toast.id] ?? 0) : 0;

  return (
    <div
      ref={ref}
      role="region"
      aria-label="Notifications"
      onPointerEnter={(e) => e.pointerType === "mouse" && setExpanded(true)}
      onPointerLeave={(e) => e.pointerType === "mouse" && setExpanded(false)}
      onFocus={() => setExpanded(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setExpanded(false);
      }}
      onClick={() => setExpanded(true)}
      style={{ height }}
      className={`fixed inset-x-3 z-40 ${isOpen ? "" : "pointer-events-none"} ${
        inDialog ? "top-3" : "bottom-[calc(4.5rem+env(safe-area-inset-bottom))] sm:bottom-6"
      }`}
    >
      {/* Read out as each one arrives. The stack itself is for the eye. */}
      <div role="status" aria-live="polite" className="sr-only">
        {live.at(-1)?.message}
      </div>
      {placed.map(({ toast: t, at, y }) => {
        const scale = isOpen ? 1 : 1 - at * 0.05;
        return (
          <ToastCard
            key={t.id}
            toast={t}
            inDialog={inDialog}
            hidden={!isOpen && at > 0}
            transform={`translateY(${direction * y}px) scale(${scale})`}
            opacity={t.leaving || at >= MAX_VISIBLE ? 0 : 1}
            zIndex={MAX_VISIBLE + 1 - at}
            onHeight={measure}
            onDismiss={() => dismiss(t.id)}
          />
        );
      })}
    </div>
  );
}

function ToastCard({
  toast,
  inDialog,
  hidden,
  transform,
  opacity,
  zIndex,
  onHeight,
  onDismiss,
}: {
  toast: Toast;
  inDialog: boolean;
  /** Behind the front one: seen, but not read or tabbed to. */
  hidden: boolean;
  transform: string;
  opacity: number;
  zIndex: number;
  onHeight: (id: number, height: number) => void;
  onDismiss: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [dx, setDx] = useState<number | null>(null);
  const start = useRef<{ x: number; y: number; id: number } | null>(null);

  useLayoutEffect(() => {
    const el = ref.current!;
    const observer = new ResizeObserver(() => onHeight(toast.id, el.offsetHeight));
    observer.observe(el);
    return () => observer.disconnect();
  }, [toast.id, onHeight]);

  function release() {
    start.current = null;
    if (dx !== null && Math.abs(dx) > SWIPE_PX) onDismiss();
    setDx(null);
  }

  return (
    <div
      ref={ref}
      data-leaving={toast.leaving ? "" : undefined}
      data-swiping={dx !== null ? "" : undefined}
      inert={hidden}
      onPointerDown={(e) => {
        if ((e.target as HTMLElement).closest("button")) return;
        start.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
      }}
      onPointerMove={(e) => {
        const from = start.current;
        if (!from || from.id !== e.pointerId) return;
        const moved = e.clientX - from.x;
        // Up and down is the page scrolling, not a swipe.
        if (dx === null && Math.abs(e.clientY - from.y) > Math.abs(moved)) {
          start.current = null;
          return;
        }
        if (dx === null && Math.abs(moved) < 6) return;
        if (dx === null) e.currentTarget.setPointerCapture(e.pointerId);
        setDx(moved);
      }}
      onPointerUp={release}
      onPointerCancel={() => {
        start.current = null;
        setDx(null);
      }}
      style={
        {
          transform: dx === null ? transform : `${transform} translateX(${dx}px)`,
          opacity: dx === null ? opacity : Math.max(0.2, 1 - Math.abs(dx) / (SWIPE_PX * 2.5)),
          zIndex,
          "--toast-from": inDialog ? "-100%" : "100%",
          transformOrigin: inDialog ? "bottom" : "top",
          [inDialog ? "top" : "bottom"]: 0,
        } as React.CSSProperties
      }
      className="toast flex items-center gap-1 py-1 pl-4 pr-1"
    >
      <p className="min-w-0 flex-1 py-2 text-sm">{toast.message}</p>
      {toast.action && (
        <button
          type="button"
          onClick={() => {
            toast.action!.onAction();
            onDismiss();
          }}
          className="btn btn-bare shrink-0 text-link!"
        >
          {toast.action.label}
        </button>
      )}
      <button type="button" onClick={onDismiss} aria-label="Dismiss" className="btn btn-bare btn-icon shrink-0">
        <Icon name="close" className="h-4 w-4" />
      </button>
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
