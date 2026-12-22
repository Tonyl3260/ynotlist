"use client";

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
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

interface Menu {
  id: number;
  x: number;
  y: number;
}

/**
 * The solo game's table: leader, Stage, Life, deck and trash on top, the Character area, the DON!! area, and
 * the hand. Clicking a card in hand plays it; dragging it onto the table does too. Right-clicking or
 * long-pressing any card opens its menu, and clicking a card in play opens it as well.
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
  const [trashOpen, setTrashOpen] = useState(false);
  const [dropping, setDropping] = useState(false);
  const versionOf = (number: string) => deckVersion(deck, number) ?? deckCard(number);
  const openMenu = (id: number, x: number, y: number) => setMenu({ id, x, y });
  const menuCard = menu && findCard(game, menu.id);

  const press = useLongPress(openMenu);
  const cardProps = (card: GameCard, onClick: (e: React.MouseEvent) => void) => ({
    onClick: (e: React.MouseEvent) => {
      if (press.fired()) return;
      onClick(e);
    },
    onContextMenu: (e: React.MouseEvent) => {
      e.preventDefault();
      openMenu(card.id, e.clientX, e.clientY);
    },
    ...press.handlers(card.id),
  });
  /** A plain click on a card in play opens its menu beside it. */
  const openBeside = (card: GameCard) => (e: React.MouseEvent) => {
    const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
    openMenu(card.id, box.right + 4, box.top);
  };

  return (
    <div className="space-y-2">
      <div
        onDragOver={(e) => {
        if (!e.dataTransfer.types.includes("application/x-solo-card")) return;
        e.preventDefault();
        setDropping(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropping(false);
      }}
      onDrop={(e) => {
        const id = Number(e.dataTransfer.getData("application/x-solo-card"));
        setDropping(false);
        if (id) onPlay(id);
      }}
        className={`space-y-2 rounded-xl border p-2 transition-colors duration-150 sm:p-3 ${
          dropping ? "border-accent bg-accent/5" : "border-line bg-surface"
        }`}
      >
        {/* Leader and Stage on the left; Life, deck and trash on the right. */}
        <div className="flex flex-wrap items-start gap-2 sm:gap-3">
          <Zone label="Leader">
            <BoardCard
              card={game.leader}
              image={versionOf(game.leader.number)?.imageUrl}
              name={versionOf(game.leader.number)?.name ?? game.leader.number}
              className="w-16 sm:w-20"
              {...cardProps(game.leader, openBeside(game.leader))}
            />
          </Zone>
          <Zone label="Stage">
            {game.stage ? (
              <BoardCard
                card={game.stage}
                image={versionOf(game.stage.number)?.imageUrl}
                name={versionOf(game.stage.number)?.name ?? game.stage.number}
                className="w-16 sm:w-20"
                {...cardProps(game.stage, openBeside(game.stage))}
              />
            ) : (
              <EmptySlot className="w-16 sm:w-20" />
            )}
          </Zone>
          <div className="ml-auto flex flex-wrap items-start gap-2 sm:gap-3">
            <Zone label={`Life · ${game.life.length} left`}>
              <div className="flex items-start">
                {game.life.length === 0 ? (
                  <EmptySlot className="w-16 sm:w-20" />
                ) : (
                  game.life.map((card, i) => (
                    <div
                      key={card.id}
                      className={`w-12 shrink-0 sm:w-14 ${i > 0 ? "-ml-8 sm:-ml-9" : ""}`}
                      style={{ zIndex: game.life.length - i }}
                    >
                      {revealLife ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={versionOf(card.number)?.imageUrl}
                          alt={`Life ${i + 1}: ${versionOf(card.number)?.name ?? card.number}`}
                          title={versionOf(card.number)?.name}
                          className="aspect-[5/7] w-full rounded-md bg-raised object-cover shadow-md"
                        />
                      ) : (
                        <CardBack label={i === 0 ? "Life" : ""} />
                      )}
                    </div>
                  ))
                )}
              </div>
            </Zone>
            <Zone label="Deck">
              <div className="relative w-16 sm:w-20">
                <CardBack label="" />
                <span className="absolute inset-0 flex items-center justify-center text-xl font-black text-text">
                  {game.deck.length}
                </span>
              </div>
            </Zone>
            <Zone label={`Trash · ${game.trash.length}`}>
              <button
                type="button"
                onClick={() => setTrashOpen(true)}
                disabled={game.trash.length === 0}
                aria-label={`Trash, ${game.trash.length} cards. Show them`}
                className="block w-16 rounded-md disabled:cursor-default sm:w-20"
              >
                {game.trash.length === 0 ? (
                  <EmptySlot className="w-full" />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={versionOf(game.trash.at(-1)!.number)?.imageUrl}
                    alt=""
                    className="aspect-[5/7] w-full rounded-md bg-raised object-cover opacity-80 grayscale-[35%]"
                  />
                )}
              </button>
            </Zone>
          </div>
        </div>

        <Zone label={`Characters · ${game.characters.length}/${MAX_CHARACTERS}`}>
          <ul className="grid grid-cols-5 gap-1.5 sm:gap-2">
            {Array.from({ length: MAX_CHARACTERS }, (_, i) => {
              const card = game.characters[i];
              return (
                <li key={card?.id ?? `empty-${i}`} className="flex aspect-square items-center justify-center">
                  {card ? (
                    <BoardCard
                      card={card}
                      image={versionOf(card.number)?.imageUrl}
                      name={versionOf(card.number)?.name ?? card.number}
                      className="w-[71%]"
                      {...cardProps(card, openBeside(card))}
                    />
                  ) : (
                    <EmptySlot className="w-[71%]" />
                  )}
                </li>
              );
            })}
          </ul>
        </Zone>

        <DonArea game={game} />
      </div>

      <Zone label={`Hand · ${game.hand.length}`}>
        {game.hand.length === 0 ? (
          <p className="py-4 text-sm text-muted">No cards in hand.</p>
        ) : (
          <ul className="flex gap-1 sm:gap-1.5">
            {game.hand.map((card) => {
              const version = versionOf(card.number);
              return (
                <li key={card.id} className="drawn min-w-0 max-w-[5.5rem] flex-1">
                  <button
                    type="button"
                    draggable={game.turn > 0}
                    onDragStart={(e) => {
                      e.dataTransfer.setData("application/x-solo-card", String(card.id));
                      e.dataTransfer.effectAllowed = "move";
                    }}
                    aria-label={`Play ${version?.name ?? card.number}, cost ${deckCard(card.number)?.cost ?? 0}`}
                    title={`${version?.name ?? card.number}: click or drag to play`}
                    className="block w-full select-none rounded-md transition-transform duration-150 [-webkit-touch-callout:none] hover:-translate-y-1"
                    {...cardProps(card, () => onPlay(card.id))}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={version?.imageUrl}
                      alt=""
                      draggable={false}
                      className="aspect-[5/7] w-full rounded-md bg-raised object-cover shadow-md"
                    />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </Zone>

      {menu && menuCard && (
        <CardMenu
          x={menu.x}
          y={menu.y}
          title={versionOf(menuCard.number)?.name ?? menuCard.number}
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
          <img src={viewing.imageUrl} alt={viewing.name} className="mx-auto aspect-[5/7] w-full max-w-sm rounded-xl bg-raised object-cover" />
        </Modal>
      )}
      {trashOpen && (
        <Modal title="Trash" description={`${game.trash.length} cards, the newest first`} width="sm:max-w-2xl" onClose={() => setTrashOpen(false)}>
          <ul className="grid grid-cols-4 gap-2 sm:grid-cols-6">
            {[...game.trash].reverse().map((card) => (
              <li key={card.id}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={versionOf(card.number)?.imageUrl}
                  alt={versionOf(card.number)?.name ?? card.number}
                  title={versionOf(card.number)?.name}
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
    [game.leader, ...(game.stage ? [game.stage] : []), ...game.characters, ...game.hand].find((c) => c.id === id) ?? null
  );
}

function Zone({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section aria-label={label} className="min-w-0">
      <h3 className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted">{label}</h3>
      {children}
    </section>
  );
}

function EmptySlot({ className }: { className: string }) {
  return <div aria-hidden="true" className={`aspect-[5/7] rounded-md border border-dashed border-line ${className}`} />;
}

/** The back of a card, for Life and the deck. */
function CardBack({ label }: { label: string }) {
  return (
    <div
      aria-hidden="true"
      className="flex aspect-[5/7] w-full items-end justify-center rounded-md border border-line-strong/60 bg-raised bg-[repeating-linear-gradient(135deg,transparent_0_6px,rgb(255_255_255/0.04)_6px_12px)] pb-1 text-[10px] font-bold uppercase tracking-wide text-muted shadow-md"
    >
      {label}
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
  onClick: (e: React.MouseEvent) => void;
  onContextMenu: (e: React.MouseEvent) => void;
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
      className={`relative block shrink-0 select-none rounded-md transition-transform duration-200 ease-out [-webkit-touch-callout:none] ${
        card.rested ? "rotate-90 scale-[0.71]" : ""
      } ${className}`}
      {...handlers}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={image} alt="" draggable={false} className="aspect-[5/7] w-full rounded-md bg-raised object-cover shadow-md" />
      {card.don > 0 && (
        <span className="absolute -right-1.5 -top-1.5 rounded-full bg-accent px-1.5 text-[11px] font-black leading-5 text-on-accent shadow">
          +{card.don}
        </span>
      )}
    </button>
  );
}

/** The DON!! deck, and the cost area's active and rested DON!!. */
function DonArea({ game }: { game: GameState }) {
  const tokens = [
    ...Array.from({ length: game.donActive }, () => false),
    ...Array.from({ length: game.donRested }, () => true),
  ];
  const attached = [game.leader, ...game.characters].reduce((sum, c) => sum + c.don, 0);
  return (
    <section aria-label="DON!!" className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg bg-raised/50 px-2.5 py-2">
      <div className="flex items-center gap-2 text-xs">
        <span className="font-semibold uppercase tracking-wide text-muted">DON!!</span>
        <span className="rounded-full bg-raised px-2 py-0.5" title="DON!! cards not yet in play">
          Deck <span className="font-bold">{game.donDeck}</span>
        </span>
      </div>
      <ul aria-hidden="true" className="flex flex-wrap gap-1">
        {tokens.map((rested, i) => (
          <li
            key={i}
            className={`flex h-6 w-9 items-center justify-center rounded-[4px] border text-[9px] font-black transition-transform duration-200 ${
              rested ? "rotate-90 scale-75 border-line bg-surface text-muted" : "border-accent/60 bg-accent/15 text-link"
            }`}
          >
            DON
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted">
        <span className="font-bold text-text">{game.donActive}</span> active ·{" "}
        <span className="font-bold text-text">{game.donRested}</span> rested
        {attached > 0 && (
          <>
            {" "}
            · <span className="font-bold text-text">{attached}</span> attached
          </>
        )}
      </p>
    </section>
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
    <div
      ref={ref}
      role="menu"
      aria-label={title}
      className="floating z-50 w-48"
      style={{ left: place.left, top: place.top }}
    >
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
