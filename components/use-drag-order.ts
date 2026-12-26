import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { flushSync } from "react-dom";
import { duration, easing, reducedMotion } from "@/lib/motion";

/** How far the mouse moves before it's a drag and not a click. */
const DRAG_PX = 6;
/** Dragging this close to the top or bottom of the window scrolls it. */
const EDGE_PX = 90;
const SCROLL_PX = 12;
/** A picked-up item grows this much. */
const LIFT = 1.03;

/** What a mouse can't drag an item by. The button that opens a tile covers all of it, so that one can. */
const CONTROLS = "button:not(.tile-open), a:not(.tile-open), input";

const slides = new WeakMap<HTMLElement, Animation>();

/**
 * Runs `change`, which moves elements, and slides each one from where it was
 * on screen to its new place. A slide still running is picked up from where
 * it got to, so quick moves never jump.
 */
function slide(elements: HTMLElement[], change: () => void, how: { duration: number; easing: string }) {
  if (reducedMotion()) {
    change();
    return;
  }
  const before = new Map(elements.map((el) => [el, el.getBoundingClientRect()]));
  change();
  for (const el of elements) {
    slides.get(el)?.cancel();
    const from = before.get(el)!;
    const to = el.getBoundingClientRect();
    const dx = from.left - to.left;
    const dy = from.top - to.top;
    if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) continue;
    slides.set(el, el.animate([{ translate: `${dx}px ${dy}px` }, { translate: "0 0" }], how));
  }
}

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
    if (!isGrip && (e.pointerType !== "mouse" || target.closest(CONTROLS))) return;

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

    const others = tiles.filter((t) => t !== tile);
    const neighbors = { duration: duration("move"), easing: easing("out") };

    function step() {
      const scroll = y < EDGE_PX ? -SCROLL_PX : y > window.innerHeight - EDGE_PX ? SCROLL_PX : 0;
      if (scroll) window.scrollBy({ top: scroll, behavior: "instant" });
      // Checked against the slots themselves, not where tiles are on screen: one
      // still sliding away from the pointer would swap straight back.
      tile.style.transform = "";
      const home = tile.getBoundingClientRect();
      const overId = others.find((t) => {
        const left = home.left + t.offsetLeft - tile.offsetLeft;
        const top = home.top + t.offsetTop - tile.offsetTop;
        return x >= left && x <= left + t.offsetWidth && y >= top && y <= top + t.offsetHeight;
      })?.dataset.item;
      if (overId && ids.includes(overId) && ids.indexOf(overId) !== ids.indexOf(id)) {
        const to = ids.indexOf(overId);
        ids = ids.filter((i) => i !== id);
        ids.splice(to, 0, id);
        // Right away, so the tile is measured in its new place below. The
        // others slide over to open its gap.
        slide(others, () => flushSync(() => setOrder(ids)), neighbors);
      }
      const slot = tile.getBoundingClientRect();
      tile.style.transform = `translate(${x - startX + box.left - slot.left}px, ${y - startY + box.top - slot.top}px) scale(${LIFT})`;
      frame = requestAnimationFrame(step);
    }

    /** `leaving` is the list going away mid-drag: nothing to animate, and no flushSync in its cleanup. */
    function stop(save: boolean, leaving = false) {
      listeners.abort();
      stopDrag.current = null;
      if (!frame) return;
      cancelAnimationFrame(frame);
      if (leaving) {
        tile.style.transform = "";
        delete tile.dataset.dragging;
        return;
      }
      const keep = save && ids.join() !== before.join();
      // Settles into its slot with a small overshoot, from wherever it was let go.
      const held = tile.style.transform;
      const from = tile.getBoundingClientRect();
      tile.style.transform = "";
      delete tile.dataset.dragging;
      const settle = () =>
        flushSync(() => {
          setDraggingId(null);
          if (!keep) setOrder(null);
        });
      slide(others, settle, neighbors);
      if (keep) onSave(ids);
      if (!reducedMotion()) {
        const to = tile.getBoundingClientRect();
        // Center to center, as the scale grows from the middle.
        const dx = from.left - to.left + (from.width - to.width) / 2;
        const dy = from.top - to.top + (from.height - to.height) / 2;
        const offset = held.replace(/translate\([^)]*\)/, `translate(${dx}px, ${dy}px)`);
        tile.style.zIndex = "20";
        tile
          .animate([{ transform: offset }, { transform: "none" }], {
            duration: duration("spring"),
            easing: easing("spring"),
          })
          .finished.catch(() => {})
          .finally(() => (tile.style.zIndex = ""));
      }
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
      tile.dataset.dragging = "";
      frame = requestAnimationFrame(step);
    });
    listen("pointerup", () => stop(true));
    listen("pointercancel", () => stop(false));
    window.addEventListener("keydown", (k) => k.key === "Escape" && stop(false), options);
    stopDrag.current = () => stop(false, true);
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
    orderOf: (id: string) => {
      const at = order?.indexOf(id);
      // One that loaded in during the drag goes after the rest.
      return at === -1 ? order!.length : at;
    },
    startDrag,
    moveWithKeys,
  };
}
