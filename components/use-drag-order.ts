import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { flushSync } from "react-dom";

/** How far the mouse moves before it's a drag and not a click. */
const DRAG_PX = 6;
/** Dragging this close to the top or bottom of the window scrolls it. */
const EDGE_PX = 90;
const SCROLL_PX = 12;

const isInside = ({ left, right, top, bottom }: DOMRect, x: number, y: number) =>
  x >= left && x <= right && y >= top && y <= bottom;

/**
 * Dragging the items of a grid into a new order. A mouse can drag an item from
 * anywhere but its buttons; touch uses its grip, so the page still scrolls.
 * Arrow keys on the grip move it too.
 *
 * Items are moved with CSS `order` until the list itself changes: moving the
 * element a finger is on would end the touch.
 */
export function useDragOrder<T extends { id: string }>(items: T[], enabled: boolean, onSave: (ids: string[]) => void) {
  const [order, setOrder] = useState<string[] | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const stopDrag = useRef<(() => void) | null>(null);
  const refocusId = useRef<string | null>(null);

  // The saved order came back in the list, so it doesn't need to be shown separately.
  const [seen, setSeen] = useState(items);
  if (items !== seen) {
    setSeen(items);
    if (!draggingId) setOrder(null);
  }

  useEffect(() => () => stopDrag.current?.(), []);
  // Moving the element loses the keyboard's place.
  useEffect(() => {
    if (!refocusId.current) return;
    document.querySelector<HTMLElement>(`[data-item="${refocusId.current}"] [data-grip]`)?.focus();
    refocusId.current = null;
  }, [items]);

  const currentIds = () => order ?? items.map((i) => i.id);

  function startDrag(e: PointerEvent<HTMLElement>, id: string) {
    const target = e.target as HTMLElement;
    const isGrip = !!target.closest("[data-grip]");
    if (!enabled || stopDrag.current || e.button !== 0 || !e.isPrimary) return;
    if (!isGrip && (e.pointerType !== "mouse" || target.closest("button"))) return;

    const tile = e.currentTarget;
    const tiles = [...tile.parentElement!.children] as HTMLElement[];
    const { pointerId, clientX: startX, clientY: startY } = e;
    const box = tile.getBoundingClientRect();
    const before = currentIds();
    const listeners = new AbortController();
    let ids = before;
    let x = startX;
    let y = startY;
    let frame = 0;

    function step() {
      const scroll = y < EDGE_PX ? -SCROLL_PX : y > window.innerHeight - EDGE_PX ? SCROLL_PX : 0;
      if (scroll) window.scrollBy({ top: scroll, behavior: "instant" });
      const overId = tiles.find((t) => t !== tile && isInside(t.getBoundingClientRect(), x, y))?.dataset.item;
      if (overId && ids.includes(overId)) {
        const to = ids.indexOf(overId);
        ids = ids.filter((i) => i !== id);
        ids.splice(to, 0, id);
        // Right away, so the tile is measured in its new place below.
        flushSync(() => setOrder(ids));
      }
      tile.style.transform = "";
      const slot = tile.getBoundingClientRect();
      tile.style.transform = `translate(${x - startX + box.left - slot.left}px, ${y - startY + box.top - slot.top}px)`;
      frame = requestAnimationFrame(step);
    }

    function stop(save: boolean) {
      listeners.abort();
      stopDrag.current = null;
      if (!frame) return;
      cancelAnimationFrame(frame);
      tile.style.transform = "";
      setDraggingId(null);
      if (save && ids.join() !== before.join()) onSave(ids);
      else setOrder(null);
      // Letting go also clicks, which would open the item.
      const block = (click: Event) => {
        click.preventDefault();
        click.stopPropagation();
      };
      window.addEventListener("click", block, { capture: true, once: true });
      setTimeout(() => window.removeEventListener("click", block, { capture: true }));
    }

    const options = { signal: listeners.signal };
    const listen = (type: "pointermove" | "pointerup" | "pointercancel", run: (p: globalThis.PointerEvent) => void) =>
      window.addEventListener(type, (p) => p.pointerId === pointerId && run(p), options);
    listen("pointermove", (p) => {
      x = p.clientX;
      y = p.clientY;
      if (frame || Math.hypot(x - startX, y - startY) < DRAG_PX) return;
      setDraggingId(id);
      frame = requestAnimationFrame(step);
    });
    listen("pointerup", () => stop(true));
    listen("pointercancel", () => stop(false));
    window.addEventListener("keydown", (k) => k.key === "Escape" && stop(false), options);
    stopDrag.current = () => stop(false);
  }

  function moveWithKeys(e: KeyboardEvent, id: string) {
    const by = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key];
    if (!enabled || !by) return;
    e.preventDefault();
    const ids = currentIds().filter((i) => i !== id);
    const to = currentIds().indexOf(id) + by;
    if (to < 0 || to > ids.length) return;
    ids.splice(to, 0, id);
    refocusId.current = id;
    setOrder(ids);
    onSave(ids);
  }

  return {
    draggingId,
    /** CSS `order` for an item. Undefined when the list is already in order. */
    orderOf: (id: string) => order?.indexOf(id),
    startDrag,
    moveWithKeys,
  };
}
