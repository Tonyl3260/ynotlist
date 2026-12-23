"use client";

import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { deckCard, deckVersion, type Deck } from "@/lib/decks";
import { actionsFor, MAX_CHARACTERS, type BoardAction, type GameCard, type GameState } from "@/lib/solo";
import type { CatalogCard } from "@/lib/types";
import { Icon } from "../ui/icons";
import { Modal } from "../ui/Modal";

const ACTION_LABELS: Record<BoardAction, string> = {
  rest: "Rest",
  untap: "Untap",
  trash: "Trash",
  hand: "Return to hand",
  don: "Attach 1 DON!!",
};

/** How long a press has to last to open the card menu on a touch screen. */
const LONG_PRESS_MS = 450;
const DRAG_TYPE = "application/x-solo-card";

/**
 * The playmat, laid out like a real one:
 *
 *   Life | Character area        (wide)
 *   Life |      Leader  Stage  | Deck
 *   DON!!| Cost area   (wide)   | Trash
 *
 * with the hand below it. --card is the width of a card on the mat, so every zone scales with the screen.
 */
const MAT_AREAS: CSSProperties = {
  gridTemplateAreas: `"life chars chars" "life front deck" "don cost trash"`,
  gridTemplateColumns: "var(--card) minmax(0, 1fr) var(--card)",
};

interface Menu {
  id: number;
  x: number;
  y: number;
}

/**
 * The solo game's playmat and hand. Clicking a card in hand plays it, and so does dragging it onto the mat.
 * Clicking a card in play, right-clicking or long-pressing any card opens its menu.
 */
export function SoloBoard({
  deck,
  game,
  revealLife,
  onPlay,
  onAction,
}: {
  deck: Deck;
  game: GameState;
  revealLife: boolean;
  onPlay: (id: number) => void;
  onAction: (id: number, action: BoardAction) => void;
}) {
  const [menu, setMenu] = useState<Menu | null>(null);
  const [viewing, setViewing] = useState<CatalogCard | null>(null);
  const [showing, setShowing] = useState<"trash" | "life" | null>(null);
  const [dropping, setDropping] = useState(false);
  const versionOf = (number: string) => deckVersion(deck, number) ?? deckCard(number);
  const nameOf = (number: string) => versionOf(number)?.name ?? number;
  const openMenu = (id: number, x: number, y: number) => setMenu({ id, x, y });
  const menuCard = menu && findCard(game, menu.id);

  const press = useLongPress(openMenu);
  const cardProps = (card: GameCard, onClick: (e: ReactMouseEvent) => void) => ({
    onClick: (e: ReactMouseEvent) => {
      if (press.fired()) return;
      onClick(e);
    },
    onContextMenu: (e: ReactMouseEvent) => {
      e.preventDefault();
      openMenu(card.id, e.clientX, e.clientY);
    },
    ...press.handlers(card.id),
  });
  /** A plain click on a card in play opens its menu beside it. */
  const openBeside = (card: GameCard) => (e: ReactMouseEvent) => {
    const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
    openMenu(card.id, box.right + 4, box.top);
  };
  const inPlay = (card: GameCard, className = "w-(--card)") => (
    <BoardCard
      card={card}
      image={versionOf(card.number)?.imageUrl}
      name={nameOf(card.number)}
      className={className}
      {...cardProps(card, openBeside(card))}
    />
  );
  const attached = [game.leader, ...game.characters].reduce((sum, c) => sum + c.don, 0);

  return (
    <div className="space-y-3">
      <div
        onDragOver={(e) => {
          if (!e.dataTransfer.types.includes(DRAG_TYPE)) return;
          e.preventDefault();
          setDropping(true);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropping(false);
        }}
        onDrop={(e) => {
          const id = Number(e.dataTransfer.getData(DRAG_TYPE));
          setDropping(false);
          if (id) onPlay(id);
        }}
        style={MAT_AREAS}
        className={`grid gap-1.5 rounded-xl border p-1.5 transition-colors duration-(--duration-press) [--card:3.1rem] sm:gap-2 sm:p-2.5 sm:[--card:4.5rem] xl:[--card:5.25rem] ${
          dropping ? "border-accent bg-accent/5" : "border-line bg-surface"
        }`}
      >
        {/* Life: face down in a column, the top card at the bottom of it, whole. */}
        <div style={{ gridArea: "life" }} className="flex flex-col items-center gap-1">
          <ZoneLabel>Life {game.life.length}</ZoneLabel>
          <button
            type="button"
            disabled={!revealLife || game.life.length === 0}
            onClick={() => setShowing("life")}
            aria-label={
              revealLife ? `Life, ${game.life.length} cards face up. Show them` : `Life, ${game.life.length} cards face down`
            }
            className="flex w-full flex-col items-center disabled:cursor-default"
          >
            {game.life.length === 0 ? (
              <EmptySlot />
            ) : (
              [...game.life].reverse().map((card, i) => (
                <div
                  key={card.id}
                  className={`w-full ${i > 0 ? "-mt-[calc(var(--card)*1.12)]" : ""}`}
                  style={{ zIndex: i }}
                >
                  {revealLife ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={versionOf(card.number)?.imageUrl}
                      alt=""
                      className="aspect-[5/7] w-full rounded-md bg-raised object-cover shadow-card"
                    />
                  ) : (
                    <CardBack />
                  )}
                </div>
              ))
            )}
          </button>
        </div>

        <Zone area="chars" label="Character area" className="px-1 py-1.5 sm:p-2">
          <ul className="relative grid grid-cols-5 gap-1 sm:gap-2" aria-label={`Characters, ${game.characters.length} of ${MAX_CHARACTERS}`}>
            {Array.from({ length: MAX_CHARACTERS }, (_, i) => {
              const card = game.characters[i];
              return (
                <li
                  key={card?.id ?? `empty-${i}`}
                  className="mx-auto flex aspect-square w-full max-w-[calc(var(--card)*1.42)] items-center justify-center"
                >
                  {card && inPlay(card, "w-[70%]")}
                </li>
              );
            })}
          </ul>
        </Zone>

        {/* Leader and Stage sit together, by the deck. */}
        <div style={{ gridArea: "front" }} className="flex items-end justify-end gap-1.5 sm:gap-2.5">
          <div className="flex flex-col items-center gap-1">
            <ZoneLabel>Leader</ZoneLabel>
            <div className="flex aspect-square w-[calc(var(--card)*1.42)] items-center justify-center">
              {inPlay(game.leader)}
            </div>
          </div>
          <div className="flex flex-col items-center gap-1">
            <ZoneLabel>Stage</ZoneLabel>
            <div className="flex aspect-square w-[calc(var(--card)*1.42)] items-center justify-center">
              {game.stage ? inPlay(game.stage) : <EmptySlot label="Stage" />}
            </div>
          </div>
        </div>

        <div style={{ gridArea: "deck" }} className="flex flex-col items-center justify-end gap-1">
          <ZoneLabel>Deck</ZoneLabel>
          <div className="relative w-full" aria-label={`Deck, ${game.deck.length} cards`} role="img">
            <CardBack stacked={game.deck.length > 1} />
            <span className="absolute inset-0 flex items-center justify-center text-lg font-black text-text sm:text-2xl">
              {game.deck.length}
            </span>
          </div>
        </div>

        <div style={{ gridArea: "don" }} className="flex flex-col items-center justify-center gap-1">
          <ZoneLabel>DON!! {game.donDeck}</ZoneLabel>
          <div className="relative w-full" aria-label={`DON!! deck, ${game.donDeck} cards`} role="img">
            {game.donDeck > 0 ? <DonCard big /> : <EmptySlot />}
          </div>
        </div>

        <Zone area="cost" label="Cost area" className="flex items-center px-1.5 py-2 sm:px-3">
          <div className="relative flex min-w-0 flex-1 flex-wrap items-center gap-1 sm:gap-1.5">
            <ul aria-hidden="true" className="flex flex-wrap items-center gap-1 sm:gap-1.5">
              {Array.from({ length: game.donActive + game.donRested }, (_, i) => (
                <li key={i} className="w-[calc(var(--card)*0.52)]">
                  <DonCard rested={i >= game.donActive} />
                </li>
              ))}
            </ul>
            <p className="ml-auto text-[11px] leading-tight text-muted sm:text-xs">
              <span className="font-bold text-text">{game.donActive}</span> active
              <br />
              <span className="font-bold text-text">{game.donRested}</span> rested
              {attached > 0 && (
                <>
                  <br />
                  <span className="font-bold text-text">{attached}</span> attached
                </>
              )}
            </p>
          </div>
        </Zone>

        <div style={{ gridArea: "trash" }} className="flex flex-col items-center justify-center gap-1">
          <ZoneLabel>Trash {game.trash.length}</ZoneLabel>
          <button
            type="button"
            onClick={() => setShowing("trash")}
            disabled={game.trash.length === 0}
            aria-label={`Trash, ${game.trash.length} cards. Show them`}
            className="block w-full rounded-md disabled:cursor-default"
          >
            {game.trash.length === 0 ? (
              <EmptySlot label="Trash" />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={versionOf(game.trash.at(-1)!.number)?.imageUrl}
                alt=""
                className="aspect-[5/7] w-full rounded-md bg-raised object-cover opacity-85 grayscale-[35%]"
              />
            )}
          </button>
        </div>
      </div>

      <section aria-label={`Hand, ${game.hand.length} cards`}>
        <ZoneLabel>Hand {game.hand.length}</ZoneLabel>
        {game.hand.length === 0 ? (
          <p className="py-4 text-sm text-muted">No cards in hand.</p>
        ) : (
          <ul className="mt-1 flex gap-1 sm:gap-1.5">
            {game.hand.map((card) => {
              const version = versionOf(card.number);
              return (
                <li key={card.id} className="drawn min-w-0 max-w-[6.5rem] flex-1">
                  <button
                    type="button"
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData(DRAG_TYPE, String(card.id));
                      e.dataTransfer.effectAllowed = "move";
                    }}
                    aria-label={`Play ${nameOf(card.number)}, cost ${deckCard(card.number)?.cost ?? 0}`}
                    title={`${nameOf(card.number)}: click or drag to play`}
                    className="block w-full select-none rounded-md transition-transform duration-(--duration-press) [-webkit-touch-callout:none] hover:-translate-y-1"
                    {...cardProps(card, () => onPlay(card.id))}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={version?.imageUrl}
                      alt=""
                      draggable={false}
                      className="aspect-[5/7] w-full rounded-md bg-raised object-cover shadow-card"
                    />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {menu && menuCard && (
        <CardMenu
          x={menu.x}
          y={menu.y}
          title={nameOf(menuCard.number)}
          actions={actionsFor(game, menu.id)}
          canAttach={game.donActive > 0}
          onPick={(action) => {
            setMenu(null);
            onAction(menu.id, action);
          }}
          onView={() => {
            setMenu(null);
            setViewing(versionOf(menuCard.number));
          }}
          onClose={() => setMenu(null)}
        />
      )}
      {viewing && (
        <Modal title={viewing.name} width="sm:max-w-md" onClose={() => setViewing(null)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={viewing.imageUrl}
            alt={viewing.name}
            className="mx-auto aspect-[5/7] w-full max-w-sm rounded-xl bg-raised object-cover"
          />
        </Modal>
      )}
      {showing && (
        <Modal
          title={showing === "trash" ? "Trash" : "Life"}
          description={
            showing === "trash"
              ? `${game.trash.length} cards, the newest first`
              : `${game.life.length} cards, the top first: the next one taken is on the left`
          }
          width="sm:max-w-2xl"
          onClose={() => setShowing(null)}
        >
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5">
            {(showing === "trash" ? [...game.trash].reverse() : game.life).map((card) => (
              <li key={card.id}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={versionOf(card.number)?.imageUrl}
                  alt={nameOf(card.number)}
                  title={nameOf(card.number)}
                  className="aspect-[5/7] w-full rounded-md bg-raised object-cover"
                />
              </li>
            ))}
          </ul>
        </Modal>
      )}
    </div>
  );
}

function findCard(game: GameState, id: number): GameCard | null {
  return (
    [game.leader, ...(game.stage ? [game.stage] : []), ...game.characters, ...game.hand].find((c) => c.id === id) ??
    null
  );
}

function ZoneLabel({ children }: { children: ReactNode }) {
  return (
    <p className="text-center text-[10px] font-semibold uppercase tracking-wide text-muted sm:text-[11px]">{children}</p>
  );
}

/** A wide zone of the mat with its name written large behind the cards, as on a playmat. */
function Zone({
  area,
  label,
  className,
  children,
}: {
  area: string;
  label: string;
  className: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-label={label}
      style={{ gridArea: area }}
      className={`relative min-w-0 overflow-hidden rounded-lg border border-line bg-raised/40 ${className}`}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 flex items-center justify-center text-center text-base font-black uppercase tracking-[0.2em] text-text/[0.07] sm:text-3xl"
      >
        {label}
      </span>
      {children}
    </section>
  );
}

function EmptySlot({ label }: { label?: string }) {
  return (
    <div
      aria-hidden="true"
      className="flex aspect-[5/7] w-(--card) items-center justify-center rounded-md border border-dashed border-line text-[9px] font-black uppercase tracking-widest text-text/15 sm:text-[11px]"
    >
      {label}
    </div>
  );
}

/** The back of a card, for Life and the deck. */
function CardBack({ stacked = false }: { stacked?: boolean }) {
  return (
    <div
      aria-hidden="true"
      className={`aspect-[5/7] w-full rounded-md border border-line-strong/60 bg-raised bg-[repeating-linear-gradient(135deg,transparent_0_6px,rgb(255_255_255/0.04)_6px_12px)] ${
        stacked ? "shadow-[0_2px_0_var(--color-line-strong),0_4px_0_var(--color-line)]" : "shadow-card"
      }`}
    />
  );
}

/** A DON!! card: active upright, rested sideways. The big one is the DON!! deck. */
function DonCard({ rested = false, big = false }: { rested?: boolean; big?: boolean }) {
  return (
    <div
      aria-hidden="true"
      className={`flex aspect-[5/7] w-full items-center justify-center rounded-[4px] border font-black italic transition-transform duration-(--duration-menu) ${
        big ? "text-xs sm:text-base" : "text-[7px] sm:text-[9px]"
      } ${
        rested
          ? "rotate-90 scale-[0.8] border-line bg-surface text-muted"
          : "border-accent/50 bg-accent/15 text-link shadow-sm"
      } ${big ? "shadow-[0_2px_0_var(--color-line-strong),0_4px_0_var(--color-line)]" : ""}`}
    >
      DON!!
    </div>
  );
}

/** A card in play. Rested cards turn sideways; attached DON!! show as a badge. */
function BoardCard({
  card,
  image,
  name,
  className,
  ...handlers
}: {
  card: GameCard;
  image: string | undefined;
  name: string;
  className: string;
  onClick: (e: ReactMouseEvent) => void;
  onContextMenu: (e: ReactMouseEvent) => void;
  onPointerDown: (e: ReactPointerEvent) => void;
  onPointerUp: () => void;
  onPointerLeave: () => void;
  onPointerMove: (e: ReactPointerEvent) => void;
}) {
  return (
    <button
      type="button"
      aria-label={`${name}${card.rested ? ", rested" : ""}${card.don ? `, ${card.don} DON!! attached` : ""}. Actions`}
      aria-haspopup="menu"
      title={name}
      className={`relative block shrink-0 select-none rounded-md transition-transform duration-(--duration-menu) ease-out [-webkit-touch-callout:none] ${
        card.rested ? "rotate-90" : ""
      } ${className}`}
      {...handlers}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={image} alt="" draggable={false} className="aspect-[5/7] w-full rounded-md bg-raised object-cover shadow-card" />
      {card.don > 0 && (
        <span className="absolute -right-1.5 -top-1.5 rounded-full bg-accent px-1.5 text-[11px] font-black leading-5 text-on-accent shadow">
          +{card.don}
        </span>
      )}
    </button>
  );
}

/** Right-click, long-press or click on a card in play. Closes on Esc, a click elsewhere or scrolling. */
function CardMenu({
  x,
  y,
  title,
  actions,
  canAttach,
  onPick,
  onView,
  onClose,
}: {
  x: number;
  y: number;
  title: string;
  actions: BoardAction[];
  canAttach: boolean;
  onPick: (action: BoardAction) => void;
  onView: () => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState({ left: x, top: y });
  // The latest onClose, so a new one each render doesn't set the menu up again.
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    const onClose = () => close.current();
    const box = ref.current!.getBoundingClientRect();
    setPlace({
      left: Math.max(8, Math.min(x, window.innerWidth - box.width - 8)),
      top: Math.max(8, Math.min(y, window.innerHeight - box.height - 8)),
    });
    ref.current!.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus({ preventScroll: true });
    const away = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && onClose();
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("pointerdown", away);
    window.addEventListener("keydown", key);
    window.addEventListener("scroll", onClose, { passive: true });
    return () => {
      window.removeEventListener("pointerdown", away);
      window.removeEventListener("keydown", key);
      window.removeEventListener("scroll", onClose);
    };
  }, [x, y]);

  return (
    <div ref={ref} role="menu" aria-label={title} className="floating z-50 w-48" style={{ left: place.left, top: place.top }}>
      <p className="truncate px-2.5 pb-1 pt-1.5 text-xs font-semibold text-muted">{title}</p>
      {actions.map((action) => (
        <button
          key={action}
          type="button"
          role="menuitem"
          disabled={action === "don" && !canAttach}
          onClick={() => onPick(action)}
          className={`flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-sm hover:bg-raised disabled:opacity-40 touch:py-2.5 ${
            action === "trash" ? "text-loss" : ""
          }`}
        >
          {ACTION_LABELS[action]}
          {action === "don" && !canAttach && <span className="ml-auto text-[11px] text-muted">none active</span>}
        </button>
      ))}
      <button
        type="button"
        role="menuitem"
        onClick={onView}
        className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-sm hover:bg-raised touch:py-2.5"
      >
        <Icon name="eye" className="h-3.5 w-3.5" />
        View card
      </button>
    </div>
  );
}

/** Opens the menu after a press held still for a moment, and swallows the click that ends it. */
function useLongPress(onLongPress: (id: number, x: number, y: number) => void) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const start = useRef({ x: 0, y: 0 });
  const didFire = useRef(false);
  const cancel = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  return {
    /** True once after a long press, so its click is ignored. */
    fired: () => {
      const was = didFire.current;
      didFire.current = false;
      return was;
    },
    handlers: (id: number) => ({
      onPointerDown: (e: ReactPointerEvent) => {
        // Mice have right-click.
        if (e.pointerType === "mouse") return;
        didFire.current = false;
        start.current = { x: e.clientX, y: e.clientY };
        cancel();
        timer.current = setTimeout(() => {
          didFire.current = true;
          onLongPress(id, start.current.x, start.current.y);
        }, LONG_PRESS_MS);
      },
      onPointerMove: (e: ReactPointerEvent) => {
        if (Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) > 10) cancel();
      },
      onPointerUp: cancel,
      onPointerLeave: cancel,
    }),
  };
}
