"use client";

import { useRef, useState, type ReactNode } from "react";
import { cardTextOf, useCardTexts } from "@/lib/card-text";
import { catalogCardId, getCardVersions, isAltVersion, targetCopies } from "@/lib/catalog";
import { useCollection, type CardActions } from "@/lib/collection-context";
import { useOwnedCopies } from "@/lib/use-owned-copies";
import { getEbayLink } from "@/lib/ebay";
import { useReveal } from "@/lib/leaks";
import { hasVersionTag, versionTags } from "@/lib/printings";
import { formatMoney, formatPrice, getTcgplayerLink } from "@/lib/tcgplayer";
import { cardImageSrc, remainingCopies, type Card, type CatalogCard } from "@/lib/types";
import { formatDate } from "@/lib/use-amounts";
import { meterFor } from "./CardTile";
import { MarketWatch } from "./MarketWatch";
import { MoveCopies } from "./MoveCopies";
import { EXCLUDE_ALTS_HINT, ExcludeAltsSwitch } from "./ExcludeAltsSwitch";
import { PlaysetMeter, playsetLabel } from "./PlaysetMeter";
import { PriceHistory } from "./PriceHistory";
import { PriceLink } from "./PriceLink";
import { Stepper } from "./Stepper";
import { Icon, type IconName } from "./ui/icons";
import { Menu } from "./ui/Menu";
import { Modal } from "./ui/Modal";
import { Switch } from "./ui/Switch";

interface SavedCardControls {
  card: Card;
  /** Copies owned: of this version, or on Playset of any version that counts. */
  ownedCopies: number;
  /** Copies of this card number in any version that counts. */
  playsetOwned: number;
  /** Copies of exactly this version in Collection. */
  versionOwned: number;
  /** On the Wishlist: Collection cards with this number in another version. */
  otherOwned: Card[];
  /** Collection entries of one exact version. Normally one at most. */
  completedOf: (version: CatalogCard) => Card[];
  actions: CardActions;
  onEdit: () => void;
  onDelete: () => void;
}

interface CatalogControls {
  /** Copies of this card number in any version that counts. */
  owned: number;
  /** Copies of one exact version in Collection. */
  versionOwned: (version: CatalogCard) => number;
  /** catalogCardIds already on the wishlist. */
  wishlisted: Set<string>;
  onAdd: (printing: CatalogCard, copies: number) => void;
  onRemove: (printing: CatalogCard) => void;
  /** Collection entries of one exact version. Normally one at most. */
  completedOf: (version: CatalogCard) => Card[];
  actions: CardActions;
}

interface CardDetailPopoutProps {
  /** The catalog printing it opens on, or null for a saved card with no match. */
  printing: CatalogCard | null;
  /** Set when opened from Wishlist, Playset or Collection. */
  saved?: SavedCardControls;
  /** Set when opened from the Catalog. */
  catalog?: CatalogControls;
  /** Extra details from the page it's on, under the price. Gets the version that's showing. */
  note?: (version: CatalogCard) => ReactNode;
  onClose: () => void;
}

/** The one card popout, shared by every page. */
export function CardDetailPopout({ printing: openedPrinting, saved, catalog, note, onClose }: CardDetailPopoutProps) {
  // Another version picked from the list. Only changes what's shown here;
  // the opened card changes only through "Use this version".
  const [otherVersion, setOtherVersion] = useState<CatalogCard | null>(null);
  // Swaps everything under the title for the price history.
  const [showPrices, setShowPrices] = useState(false);
  const printing = otherVersion ?? openedPrinting;
  const shownCard = otherVersion ? undefined : saved?.card;
  const name = shownCard?.name || printing?.name || "Untitled card";
  const cardNumber = shownCard?.cardNumber || printing?.cardNumber;
  const imageSrc = shownCard ? cardImageSrc(shownCard) : printing?.imageUrl;
  const versions = getCardVersions(openedPrinting?.cardNumber ?? saved?.card.cardNumber);
  const hasOtherVersions = versions.some((v) => v !== openedPrinting);
  const link = getTcgplayerLink(printing, { name: shownCard?.name ?? printing?.name, cardNumber });
  const ebay = getEbayLink({ name, cardNumber });
  const { wishlisted } = useOwnedCopies();
  const actions = saved?.actions ?? catalog?.actions;
  const subtitle = [cardNumber, printing?.set, printing?.rarity, printing?.isAltArt && "Alt art"]
    .filter(Boolean)
    .join(" · ");

  if (showPrices && printing) {
    return (
      <Modal title={name} description={subtitle || undefined} width="sm:max-w-4xl" onClose={onClose}>
        <button type="button" autoFocus onClick={() => setShowPrices(false)} className="btn btn-quiet mb-4">
          <Icon name="chevron" className="h-4 w-4 rotate-90 text-muted" />
          Back to card
        </button>
        <PriceHistory card={printing} />
      </Modal>
    );
  }

  return (
    <Modal title={name} description={subtitle || undefined} width="sm:max-w-4xl" onClose={onClose}>
      {/* Two columns on desktop. On phones their parts are laid out as one grid, with the price beside the picture. */}
      <div className="grid grid-cols-[42%_1fr] gap-4 sm:grid-cols-[15.25rem_1fr] sm:gap-7">
        <div className="space-y-5 max-sm:contents">
          <div className="relative max-sm:order-1">
            <TiltArt src={imageSrc} alt={name} />
            {printing && actions && (
              <WishlistHeart
                name={printing.name}
                on={wishlisted.has(catalogCardId(printing))}
                onToggle={(on) =>
                  void (on ? actions.addToWishlist(printing, 1) : actions.removeFromWishlist(printing))
                }
              />
            )}
          </div>
          {printing && (
            <div className="max-sm:order-4 max-sm:col-span-full">
              <CardFacts printing={printing} />
            </div>
          )}
        </div>

        <div className="min-w-0 space-y-5 max-sm:contents">
          {/* Price on the left, links on the right; the links wrap under it where they don't fit. */}
          <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3 max-sm:order-2">
            {printing && (
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <p className="text-3xl font-black leading-none max-sm:text-2xl max-sm:leading-none max-[22rem]:text-lg max-[22rem]:leading-none">{formatPrice(printing)}</p>
                  {printing.productId && (
                    <MarketWatch
                      key={printing.productId}
                      card={{ ...printing, productId: printing.productId }}
                      catalogPrice={printing.marketPrice}
                    />
                  )}
                </div>
                {printing.marketPrice !== null && (
                  <p className="mt-1 text-xs text-muted">
                    {printing.lowPrice !== null && `Low ${formatMoney(printing.lowPrice)} · `}
                    <span className="whitespace-nowrap">as of {formatDate(printing.priceDate)}</span>
                  </p>
                )}
              </div>
            )}
            <div className="flex flex-wrap gap-2 max-sm:flex-col max-sm:*:px-3">
              {link ? (
                <a href={link.url} target="_blank" rel="noopener noreferrer" aria-label={link.label} title={link.label} className="btn btn-quiet">
                  <Icon name="external" className="h-4 w-4 text-muted" />
                  TCGplayer
                </a>
              ) : (
                <p className="text-xs text-muted">Add a card number to get a TCGplayer link</p>
              )}
              {ebay && (
                <a href={ebay.url} target="_blank" rel="noopener noreferrer" aria-label={ebay.label} title={ebay.label} className="btn btn-quiet">
                  <Icon name="external" className="h-4 w-4 text-muted" />
                  Sold on eBay
                </a>
              )}
              {printing?.productId && (
                <button type="button" onClick={() => setShowPrices(true)} className="btn btn-quiet">
                  <Icon name="chart" className="h-4 w-4 text-muted" />
                  Price history
                </button>
              )}
            </div>
          </div>

          <div className="space-y-4 max-sm:order-3 max-sm:col-span-full">
            {printing && note?.(printing)}
            <div className="space-y-4 rounded-lg border border-line p-4">
              {saved && !otherVersion && (
                <>
                  <SavedHeader {...saved} printing={openedPrinting} />
                  <SavedControls {...saved} printing={openedPrinting} />
                </>
              )}
              {saved && otherVersion && (
                <OtherVersionControls
                  key={catalogCardId(otherVersion)}
                  version={otherVersion}
                  entries={saved.completedOf(otherVersion)}
                  actions={saved.actions}
                  playsetOwned={saved.playsetOwned}
                  onUse={
                    saved.card.section === "playables" && saved.card.status === "active"
                      ? () => {
                          setOtherVersion(null);
                          void saved.actions.chooseVersion(saved.card, otherVersion);
                        }
                      : undefined
                  }
                  onBack={() => setOtherVersion(null)}
                />
              )}
              {catalog && printing && (
                <>
                  <YourCopies version={printing} versionOwned={catalog.versionOwned(printing)} playsetOwned={catalog.owned} />
                  <CatalogCardControls key={catalogCardId(printing)} version={printing} catalog={catalog} />
                </>
              )}
            </div>
          </div>

          {hasOtherVersions && (
            <section className="max-sm:order-5 max-sm:col-span-full">
              <h3 className="mb-2 text-sm font-semibold">Versions ({versions.length})</h3>
              <ul className="grid grid-cols-3 gap-2 lg:grid-cols-4">
                {versions.map((v) => (
                  <VersionTile
                    key={catalogCardId(v)}
                    version={v}
                    isShown={v === printing}
                    onPick={() => setOtherVersion(v === openedPrinting ? null : v)}
                  />
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </Modal>
  );
}

/** One line of the controls: what it is on the left, the control on the right. */
function ControlRow({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0 text-sm">
        <p className="font-semibold">{label}</p>
        {hint && <p className="text-muted">{hint}</p>}
      </div>
      {children}
    </div>
  );
}


/** Leans toward a mouse pointer like a card held to the light. Still on touch and with reduced motion. */
export function TiltArt({ src, alt }: { src: string | undefined; alt: string }) {
  const ref = useRef<HTMLDivElement>(null);

  function handleMove(e: React.PointerEvent) {
    if (e.pointerType !== "mouse") return;
    const el = ref.current!;
    const box = el.parentElement!.getBoundingClientRect();
    const x = (e.clientX - box.left) / box.width - 0.5;
    const y = (e.clientY - box.top) / box.height - 0.5;
    el.dataset.active = "";
    el.style.setProperty("--ry", `${x * 14}deg`);
    el.style.setProperty("--rx", `${y * -10}deg`);
    el.style.setProperty("--gx", `${x * 50}%`);
    el.style.setProperty("--gy", `${y * 50}%`);
  }

  function handleLeave() {
    const el = ref.current!;
    delete el.dataset.active;
    el.style.removeProperty("--rx");
    el.style.removeProperty("--ry");
  }

  return (
    <div onPointerMove={handleMove} onPointerLeave={handleLeave}>
      <div ref={ref} className="tilt bg-raised">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={alt} className="block aspect-[5/7] w-full object-contain" />
      </div>
    </div>
  );
}

function VersionOwned({ count }: { count: number }) {
  return <p className="mb-1.5 text-sm font-semibold">You own {count} of this version</p>;
}

/** "Your copies" on every saved card, like Discover's. Cards with no catalog match keep the plain meter. */
function SavedHeader({
  printing,
  ...saved
}: Pick<SavedCardControls, "card" | "ownedCopies" | "versionOwned" | "playsetOwned" | "otherOwned"> & {
  printing: CatalogCard | null;
}) {
  if (!printing) return saved.card.status === "active" ? <SavedMeter {...saved} /> : null;
  return (
    <div>
      <YourCopies version={printing} versionOwned={saved.versionOwned} playsetOwned={saved.playsetOwned} />
      <OtherOwned cards={saved.otherOwned} />
    </div>
  );
}

function OtherOwned({ cards }: { cards: Card[] }) {
  if (cards.length === 0) return null;
  return (
    <p className="mt-1.5 text-sm text-gain">
      Other versions you own: {cards.map((c) => `${c.copiesAcquired} × ${c.name || "Untitled card"}`).join(", ")}
    </p>
  );
}

/** For Buylist cards with no catalog match. */
function SavedMeter({
  card,
  ownedCopies,
  versionOwned,
  otherOwned,
}: Pick<SavedCardControls, "card" | "ownedCopies" | "versionOwned" | "otherOwned">) {
  const meter = meterFor(card, ownedCopies);
  return (
    <div>
      {/* The Wishlist's own label already counts just this version. */}
      {card.section === "playables" && <VersionOwned count={versionOwned} />}
      <p className="mb-1.5 text-sm font-semibold">{meter.label}</p>
      <PlaysetMeter {...meter} className="h-2!" />
      <OtherOwned cards={otherOwned} />
    </div>
  );
}

function SavedControls({
  card,
  playsetOwned,
  printing,
  completedOf,
  actions,
  onEdit,
  onDelete,
}: Pick<SavedCardControls, "card" | "playsetOwned" | "completedOf" | "actions" | "onEdit" | "onDelete"> & {
  /** Null for a card with no match in the catalog, which can't be added to the Wishlist from here. */
  printing: CatalogCard | null;
}) {
  const isSelling = card.status === "selling";
  const isIncoming = card.status === "incoming";
  const isCompleted = card.status !== "active";
  const isWishlist = !isCompleted && card.section === "aa_wishlist";
  // This entry's own setting, in the Add row like on Discover.
  const excludeSwitch = isAltVersion(card) && (
    <Switch
      label="Exclude from playset"
      checked={!!card.excludeFromPlayset}
      onToggle={() => void actions.setExcluded([card], !card.excludeFromPlayset)}
      stateText={card.excludeFromPlayset ? "On" : "Off"}
    />
  );

  return (
    <div className="space-y-4">
      {isCompleted ? (
        <>
          <ControlRow
            label={isSelling ? "For sale" : isIncoming ? "On the way" : "In Collection"}
            hint={
              printing?.marketPrice != null
                ? `Worth\u00a0${formatMoney(printing.marketPrice * card.copiesAcquired)}`
                : undefined
            }
          >
            <Stepper
              label={isSelling ? "Copies to sell" : isIncoming ? "Copies on the way" : "Copies of this version"}
              value={card.copiesAcquired}
              min={0}
              onStep={(v) => void actions.setCompletedCount(card, v)}
            />
          </ControlRow>
          {printing ? (
            <AddCopies version={printing} entries={completedOf(printing)} actions={actions} toggle={excludeSwitch} />
          ) : (
            excludeSwitch && <div className="-ml-2 flex">{excludeSwitch}</div>
          )}
          <MoveCopies card={card} actions={actions} />
        </>
      ) : (
        <>
          <ControlRow label="Copies needed">
            <Stepper
              label="Copies needed"
              value={remainingCopies(card)}
              min={0}
              onStep={(v) => void actions.setNeeded(card, v)}
            />
          </ControlRow>
          <AddPanel
            buttons={[
              { place: "Collection", onAdd: (copies) => actions.addCopies(card, copies) },
              { place: "Incoming", onAdd: (copies) => actions.moveToIncoming(card, copies) },
              isWishlist && {
                place: "Buylist",
                onAdd: (copies) => actions.setNeeded(card, remainingCopies(card) + copies),
              },
            ]}
            toggle={card.section === "playables" && <ExcludeAltsSwitch />}
          />
          {card.section === "playables" && <p className="-mt-2 text-xs text-muted">{EXCLUDE_ALTS_HINT}</p>}
        </>
      )}
      {card.notes && <p className="max-w-[65ch] whitespace-pre-line text-sm text-muted">{card.notes}</p>}
      {(card.soldPrice !== undefined || card.soldDate) && (
        <p className="text-sm text-muted">
          Sold{card.soldPrice !== undefined && ` for ${formatMoney(card.soldPrice)}`}
          {card.soldDate && ` on ${card.soldDate}`}
        </p>
      )}
      <div className="-mx-3 -mb-2 flex justify-between border-t border-line pt-2">
        <button type="button" onClick={onEdit} className="btn btn-bare">
          <Icon name="edit" className="h-4 w-4" />
          Edit
        </button>
        <button type="button" onClick={onDelete} className="btn btn-danger-quiet">
          <Icon name="trash" className="h-4 w-4" />
          {isCompleted ? "Remove all" : "Delete"}
        </button>
      </div>
    </div>
  );
}

type Place = "Collection" | "Incoming" | "Sell" | "Buylist";

const PLACE_ICONS: Record<Place, IconName> = {
  Collection: "completed",
  Incoming: "incoming",
  Sell: "portfolio",
  Buylist: "missing",
};

interface AddButton {
  place: Place;
  onAdd: (copies: number) => void | Promise<void>;
}

/** The last place picked in the Add menu, kept for the next card. */
const PLACE_KEY = "ynotlist:add-to";

function rememberedPlace(): Place | null {
  try {
    return localStorage.getItem(PLACE_KEY) as Place | null;
  } catch {
    return null;
  }
}

/**
 * The one Add row on every card: an optional toggle on the left, then the
 * count and a split button. Its menu picks where copies go, and the main
 * button keeps that choice.
 */
function AddPanel({ buttons, toggle }: { buttons: (AddButton | false | null | undefined)[]; toggle?: ReactNode }) {
  const [copies, setCopies] = useState(1);
  const [pending, setPending] = useState(false);
  const [picked, setPicked] = useState(rememberedPlace);
  const shown = buttons.filter((b): b is AddButton => !!b);
  const current = shown.find((b) => b.place === picked) ?? shown[0];
  if (!current) return null;

  function pick(place: Place) {
    setPicked(place);
    try {
      localStorage.setItem(PLACE_KEY, place);
    } catch {
      // Private mode: it's kept until the popout closes.
    }
  }

  async function add() {
    if (pending) return;
    setPending(true);
    try {
      await current.onAdd(copies);
      setCopies(1);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-line pt-4">
      {toggle && <div className="-ml-2 flex">{toggle}</div>}
      <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
        <Stepper label="Copies to add" value={copies} min={1} onStep={setCopies} />
        <div className="inline-flex">
          <button
            type="button"
            onClick={() => void add()}
            disabled={pending}
            aria-busy={pending}
            className="btn btn-add rounded-r-none! pr-3!"
          >
            <Icon name={PLACE_ICONS[current.place]} className="h-4 w-4" />
            Add to {current.place}
          </button>
          <Menu
            label="Choose where to add"
            items={shown.map((b) => ({
              label: b.place,
              icon: PLACE_ICONS[b.place],
              checked: b.place === current.place,
              onSelect: () => pick(b.place),
            }))}
            className="btn btn-add rounded-l-none! border-l-black/25! px-2.5!"
          >
            <Icon name="chevron" className="h-4 w-4" />
          </Menu>
        </div>
      </div>
    </div>
  );
}

/** Adds copies of one version to Collection, Incoming or Sell. */
function AddCopies({
  version,
  entries,
  actions,
  toggle,
}: {
  version: CatalogCard;
  /** This version's entries in Collection. */
  entries: Card[];
  actions: CardActions;
  /** Replaces the "Exclude from playset" switch, for a saved card's own. */
  toggle?: ReactNode;
}) {
  const { excludeAlts } = useCollection();
  // Used for the first copies added; after that the Collection entry has its own setting.
  const [excludeIfNew, setExcludeIfNew] = useState(excludeAlts && version.isAltArt);
  const excluded = entries.length > 0 ? !!entries[0].excludeFromPlayset : excludeIfNew;

  return (
    <AddPanel
      buttons={[
        { place: "Collection", onAdd: (copies) => actions.addVersion(version, copies, excludeIfNew) },
        { place: "Incoming", onAdd: (copies) => actions.addToOwned("incoming", version, copies, excludeIfNew) },
        // Copies you already own are moved to Sell instead: see MoveCopies.
        entries.length === 0 && {
          place: "Sell",
          onAdd: (copies) => actions.addToOwned("selling", version, copies, excludeIfNew),
        },
      ]}
      toggle={
        toggle !== undefined
          ? toggle
          : version.isAltArt && (
          <Switch
            label="Exclude from playset"
            checked={excluded}
            onToggle={() =>
              entries.length > 0 ? void actions.setExcluded(entries, !excluded) : setExcludeIfNew(!excluded)
            }
            stateText={excluded ? "On" : "Off"}
          />
        )
      }
    />
  );
}

/** "Your copies", how many of the playset and of this version, and the playset bar. */
function YourCopies({
  version,
  versionOwned,
  playsetOwned,
}: {
  version: CatalogCard;
  versionOwned: number;
  playsetOwned: number;
}) {
  const total = targetCopies(version.cardNumber);
  return (
    <div>
      <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-sm">
        <p className="font-semibold">Your copies</p>
        <p className="text-muted">
          {playsetOwned}/{total} playset · {versionName(version)} ×{versionOwned}
        </p>
      </div>
      <PlaysetMeter owned={playsetOwned} total={total} label={playsetLabel(playsetOwned, total)} className="h-2!" />
    </div>
  );
}

/** What a version is called next to the others, e.g. "Parallel", or "Regular". */
function versionName(v: CatalogCard): string {
  return (
    versionTags(v.name)
      .filter((tag) => hasVersionTag(`(${tag})`))
      .join(", ") || "Regular"
  );
}

/** Round heart on the card picture: filled when this version is on the Wishlist. */
function WishlistHeart({ name, on, onToggle }: { name: string; on: boolean; onToggle: (on: boolean) => void }) {
  const label = on ? "Remove from Wishlist" : "Add to Wishlist";
  return (
    <button
      type="button"
      onClick={() => onToggle(!on)}
      aria-pressed={on}
      aria-label={`${label}: ${name}`}
      title={label}
      // The ::after makes the tap area 44px.
      className={`press absolute right-2 top-2 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-black/55 backdrop-blur-sm hover:bg-black/70 touch:after:absolute touch:after:-inset-1 ${
        on ? "text-link" : "text-white"
      }`}
    >
      <Icon name="heart" className="h-4 w-4" filled={on} />
    </button>
  );
}

/** Shown while looking at a version other than the saved card's. */
function OtherVersionControls({
  version,
  entries,
  actions,
  playsetOwned,
  onUse,
  onBack,
}: {
  version: CatalogCard;
  /** This version's entries in Collection. */
  entries: Card[];
  actions: CardActions;
  playsetOwned: number;
  /** Tracks this version in Playset instead. */
  onUse?: () => void;
  onBack: () => void;
}) {
  return (
    <div className="space-y-4">
      <YourCopies
        version={version}
        versionOwned={entries.reduce((sum, c) => sum + c.copiesAcquired, 0)}
        playsetOwned={playsetOwned}
      />
      <AddCopies version={version} entries={entries} actions={actions} />
      {entries[0] && <MoveCopies card={entries[0]} actions={actions} />}
      <div className="flex flex-wrap gap-2 border-t border-line pt-4">
        {onUse && (
          <button type="button" onClick={onUse} className="btn btn-quiet">
            Use this version in Playset
          </button>
        )}
        <button type="button" onClick={onBack} className="btn btn-bare text-link! first:-ml-3.5">
          Back to my card
        </button>
      </div>
    </div>
  );
}

/** Adds the version being looked at to Collection, Incoming or Sell. */
function CatalogCardControls({ version, catalog }: { version: CatalogCard; catalog: CatalogControls }) {
  const wishlisted = catalog.wishlisted.has(catalogCardId(version));
  const entries = catalog.completedOf(version);
  return (
    <div className="space-y-4">
      {wishlisted && (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-line pt-4">
          <p className="flex items-center gap-2 text-sm font-semibold">
            <Icon name="heart" className="h-4 w-4" filled />
            On your Wishlist
          </p>
          <button type="button" onClick={() => catalog.onRemove(version)} className="btn btn-quiet">
            Remove from Wishlist
          </button>
        </div>
      )}
      <AddCopies version={version} entries={entries} actions={catalog.actions} />
      {entries[0] && <MoveCopies card={entries[0]} actions={catalog.actions} />}
    </div>
  );
}

function VersionTile({ version: v, isShown, onPick }: { version: CatalogCard; isShown: boolean; onPick: () => void }) {
  return (
    <li
      className={`rounded-lg border p-1.5 transition-colors duration-(--duration-press) ${
        isShown ? "border-text bg-raised" : "border-line hover:bg-raised"
      }`}
    >
      <button
        type="button"
        onClick={onPick}
        aria-pressed={isShown}
        title={v.name}
        className="block w-full rounded text-left text-xs"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={v.imageUrl} alt="" loading="lazy" className="aspect-[5/7] w-full rounded object-cover" />
        <span className="mt-1.5 block font-semibold">
          {versionName(v)}
        </span>
        <span className="block text-muted">{v.set}</span>
      </button>
      <div className="-ml-1 flex touch:ml-0 touch:block">
        <PriceLink printing={v} link={v.marketPrice === null ? getEbayLink(v) : getTcgplayerLink(v, v)} cardName={v.name} />
      </div>
    </li>
  );
}

function CardFacts({ printing }: { printing: CatalogCard }) {
  const texts = useCardTexts();
  const text = texts && cardTextOf(texts, printing);
  const reveal = useReveal(printing.cardNumber);
  const facts = [
    ["Color", printing.color],
    ["Cost", printing.cost],
    ["Power", printing.power],
    ["Counter", printing.counter],
    ["Attribute", printing.attribute],
    ["Subtypes", printing.subTypes ?? reveal?.subTypes ?? null],
    ["Revealed", reveal?.revealedOn ? formatDate(reveal.revealedOn) : null],
  ].filter(([, value]) => value !== null && value !== "");
  return (
    <section className="space-y-4 text-sm">
      <dl className="flex flex-wrap gap-x-5 gap-y-2">
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-muted">{label}</dt>
            <dd className="font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
      {text && <p className="max-w-prose whitespace-pre-line text-base leading-relaxed text-text">{text}</p>}
    </section>
  );
}
