"use client";

import { useRef, useState, type ReactNode } from "react";
import { cardTextOf, useCardTexts } from "@/lib/card-text";
import { catalogCardId, getCardVersions, isAltVersion, targetCopies } from "@/lib/catalog";
import { useCollection, type CardActions } from "@/lib/collection-context";
import { useReveal } from "@/lib/leaks";
import { hasVersionTag, versionTags } from "@/lib/printings";
import { formatMoney, formatPrice, getTcgplayerLink } from "@/lib/tcgplayer";
import { cardImageSrc, remainingCopies, type Card, type CatalogCard } from "@/lib/types";
import { formatDate } from "@/lib/use-amounts";
import { meterFor } from "./CardTile";
import { MarketWatch } from "./MarketWatch";
import { EXCLUDE_ALTS_HINT, ExcludeAltsSwitch } from "./ExcludeAltsSwitch";
import { PlaysetMeter, playsetLabel, versionLabel } from "./PlaysetMeter";
import { PriceHistory } from "./PriceHistory";
import { PriceLink } from "./PriceLink";
import { Stepper } from "./Stepper";
import { Icon } from "./ui/icons";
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
      <div className="grid gap-x-4 gap-y-5 sm:grid-cols-[19rem_1fr] sm:grid-rows-[auto_auto_1fr] sm:gap-x-7">
        <div className="self-start max-sm:mx-auto max-sm:w-52 sm:sticky sm:top-0 sm:row-span-3">
          <TiltArt src={imageSrc} alt={name} />
        </div>

        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            {printing && (
              <div>
                <p className="text-3xl font-black leading-none">{formatPrice(printing)}</p>
                {printing.marketPrice !== null && (
                  <p className="mt-1 text-xs text-muted">
                    {printing.lowPrice !== null && `Low ${formatMoney(printing.lowPrice)} · `}as of {printing.priceDate}
                  </p>
                )}
              </div>
            )}
            {link ? (
              <a href={link.url} target="_blank" rel="noopener noreferrer" className="btn btn-quiet">
                {link.label}
                <Icon name="external" className="h-4 w-4 text-muted" />
              </a>
            ) : (
              <div>
                <button type="button" disabled className="btn btn-quiet">
                  View on TCGplayer
                </button>
                <p className="mt-1 text-xs text-muted">Add a card number to get a link</p>
              </div>
            )}
          </div>

          {printing?.productId && (
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => setShowPrices(true)} className="btn btn-quiet">
                <Icon name="chart" className="h-4 w-4 text-muted" />
                View price history
              </button>
              <MarketWatch
                key={printing.productId}
                card={{ ...printing, productId: printing.productId }}
                catalogPrice={printing.marketPrice}
              />
            </div>
          )}

          {printing && note?.(printing)}

          {saved && !otherVersion && <SavedMeter {...saved} />}
          {catalog && printing && (
            <div>
              <VersionOwned count={catalog.versionOwned(printing)} />
              <PlaysetMeter
                owned={catalog.versionOwned(printing)}
                total={targetCopies(printing.cardNumber)}
                label={versionLabel(catalog.versionOwned(printing), targetCopies(printing.cardNumber))}
                className="h-2!"
              />
              <p className="mt-1.5 text-sm text-muted">
                {playsetLabel(catalog.owned, targetCopies(printing.cardNumber))}
              </p>
            </div>
          )}
        </div>

        <div className="sm:col-start-2">
          {saved && otherVersion && (
            <OtherVersionControls
              key={catalogCardId(otherVersion)}
              version={otherVersion}
              entries={saved.completedOf(otherVersion)}
              actions={saved.actions}
              onWant={
                saved.card.section === "aa_wishlist" || saved.card.status === "completed"
                  ? (copies) => void saved.actions.addMoreToWishlist(otherVersion, copies)
                  : undefined
              }
              wantedIn={saved.card.status === "completed" ? "Wishlist" : "Buylist"}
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
          {saved && !otherVersion && <SavedControls {...saved} printing={openedPrinting} />}
          {catalog && printing && (
            <CatalogCardControls key={catalogCardId(printing)} version={printing} catalog={catalog} />
          )}
        </div>

        <div className="space-y-5 sm:col-start-2">
          {hasOtherVersions && (
            <section>
              <h3 className="mb-2 text-sm font-semibold">Versions ({versions.length})</h3>
              <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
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
          {printing && <CardFacts printing={printing} />}
        </div>
      </div>
    </Modal>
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

function SavedMeter({
  card,
  ownedCopies,
  playsetOwned,
  versionOwned,
  otherOwned,
}: Pick<SavedCardControls, "card" | "ownedCopies" | "playsetOwned" | "versionOwned" | "otherOwned">) {
  if (card.status === "completed") {
    // Without a number there's no playset to count towards.
    if (!card.cardNumber) return <VersionOwned count={card.copiesAcquired} />;
    return (
      <div>
        <VersionOwned count={versionOwned} />
        <p className="text-sm font-semibold">{playsetLabel(playsetOwned, targetCopies(card.cardNumber))}</p>
      </div>
    );
  }
  const meter = meterFor(card, ownedCopies);
  return (
    <div>
      {/* The Wishlist's own label already counts just this version. */}
      {card.section === "playables" && <VersionOwned count={versionOwned} />}
      <p className="mb-1.5 text-sm font-semibold">{meter.label}</p>
      <PlaysetMeter {...meter} className="h-2!" />
      {otherOwned.length > 0 && (
        <p className="mt-1.5 text-sm text-gain">
          Other versions in Collection:{" "}
          {otherOwned.map((c) => `${c.copiesAcquired} × ${c.name || "Untitled card"}`).join(", ")}
        </p>
      )}
    </div>
  );
}

function SavedControls({
  card,
  printing,
  actions,
  onEdit,
  onDelete,
}: Pick<SavedCardControls, "card" | "actions" | "onEdit" | "onDelete"> & {
  /** Null for a card with no match in the catalog, which can't be added to the Wishlist from here. */
  printing: CatalogCard | null;
}) {
  const [amount, setAmount] = useState(1);
  const [pending, setPending] = useState(false);
  const isCompleted = card.status === "completed";
  const isWishlist = !isCompleted && card.section === "aa_wishlist";

  async function addCopies() {
    if (pending) return;
    setPending(true);
    try {
      await actions.addCopies(card, amount);
      setAmount(1);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-x-6 gap-y-3 max-sm:gap-x-3">
        {isCompleted ? (
          <>
            <div>
              <p className="mb-1 text-sm text-muted">Copies of this version</p>
              <Stepper
                label="Copies of this version"
                value={card.copiesAcquired}
                min={0}
                onStep={(v) => void actions.setCompletedCount(card, v)}
              />
            </div>
            {printing && (
              <div>
                <p className="mb-1 text-sm text-muted">More copies you want</p>
                <div className="flex flex-wrap gap-2">
                  <Stepper label="More copies you want" value={amount} min={1} onStep={setAmount} />
                  <button
                    type="button"
                    onClick={() => {
                      void actions.addMoreToWishlist(printing, amount);
                      setAmount(1);
                    }}
                    className="btn btn-add"
                  >
                    <Icon name="heart" className="h-4 w-4" />
                    Add {amount} to Wishlist
                  </button>
                </div>
              </div>
            )}
          </>
        ) : (
          <>
            <div>
              <p className="mb-1 text-sm text-muted">Copies needed</p>
              <Stepper
                label="Copies needed"
                value={remainingCopies(card)}
                min={0}
                onStep={(v) => void actions.setNeeded(card, v)}
              />
            </div>
            <div>
              <p className="mb-1 text-sm text-muted">{isWishlist ? "Copies to add" : "Copies you got"}</p>
              <div className="flex flex-wrap gap-2">
                <Stepper label="Copies to add" value={amount} min={1} onStep={setAmount} />
                {isWishlist && (
                  <button
                    type="button"
                    onClick={() => {
                      void actions.setNeeded(card, remainingCopies(card) + amount);
                      setAmount(1);
                    }}
                    className="btn btn-add"
                  >
                    Add {amount} to Buylist
                  </button>
                )}
                <button
                  type="button"
                  onClick={addCopies}
                  disabled={pending}
                  aria-busy={pending}
                  className={`btn ${isWishlist ? "btn-add-outline" : "btn-add"}`}
                >
                  {isWishlist ? `Add ${amount} to Collection` : "Add"}
                </button>
              </div>
            </div>
          </>
        )}
      </div>
      {(isCompleted ? isAltVersion(card) : card.section === "playables") && (
        <div>
          <div className="-ml-2 flex">
            {isCompleted ? (
              <Switch
                label="Exclude from playset"
                checked={!!card.excludeFromPlayset}
                onToggle={() => void actions.setExcluded([card], !card.excludeFromPlayset)}
                stateText={card.excludeFromPlayset ? "On" : "Off"}
              />
            ) : (
              <ExcludeAltsSwitch />
            )}
          </div>
          {!isCompleted && <p className="text-xs text-muted">{EXCLUDE_ALTS_HINT}</p>}
        </div>
      )}
      {card.notes && <p className="whitespace-pre-line text-sm text-muted">{card.notes}</p>}
      {(card.soldPrice !== undefined || card.soldDate) && (
        <p className="text-sm text-muted">
          Sold{card.soldPrice !== undefined && ` for ${formatMoney(card.soldPrice)}`}
          {card.soldDate && ` on ${card.soldDate}`}
        </p>
      )}
      <div className="-ml-3.5 flex">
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

/** How many copies, and the button that puts them in Collection. `children` can add another button for the same amount. */
function AddCopies({
  version,
  entries,
  actions,
  children,
}: {
  version: CatalogCard;
  /** This version's entries in Collection. */
  entries: Card[];
  actions: CardActions;
  children?: (copies: number) => ReactNode;
}) {
  const { excludeAlts } = useCollection();
  const [copies, setCopies] = useState(1);
  const [pending, setPending] = useState(false);
  // Used for the first copies added; after that the Collection entry has its own setting.
  const [excludeIfNew, setExcludeIfNew] = useState(excludeAlts && version.isAltArt);
  const excluded = entries.length > 0 ? !!entries[0].excludeFromPlayset : excludeIfNew;

  async function add() {
    setPending(true);
    try {
      await actions.addVersion(version, copies, excludeIfNew);
      setCopies(1);
    } finally {
      setPending(false);
    }
  }

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        <Stepper label="Copies to add" value={copies} min={1} onStep={setCopies} />
        {children?.(copies)}
        <button type="button" onClick={add} disabled={pending} aria-busy={pending} className="btn btn-add-outline">
          Add {copies} to Collection
        </button>
      </div>
      {version.isAltArt && (
        <div className="-ml-2 mt-2 flex">
          <Switch
            label="Exclude from playset"
            checked={excluded}
            onToggle={() =>
              entries.length > 0 ? void actions.setExcluded(entries, !excluded) : setExcludeIfNew(!excluded)
            }
            stateText={excluded ? "On" : "Off"}
          />
        </div>
      )}
    </div>
  );
}

/** Shown while looking at a version other than the saved card's. */
function OtherVersionControls({
  version,
  entries,
  actions,
  onWant,
  wantedIn,
  onUse,
  onBack,
}: {
  version: CatalogCard;
  /** This version's entries in Collection. */
  entries: Card[];
  actions: CardActions;
  /** Adds this version to the Wishlist too. */
  onWant?: (copies: number) => void;
  /** What the button for that calls the list. */
  wantedIn: "Wishlist" | "Buylist";
  /** Tracks this version in Playset instead. */
  onUse?: () => void;
  onBack: () => void;
}) {
  return (
    <div>
      <VersionOwned count={entries.reduce((sum, c) => sum + c.copiesAcquired, 0)} />
      <AddCopies version={version} entries={entries} actions={actions}>
        {onWant &&
          ((copies) => (
            <button type="button" onClick={() => onWant(copies)} className="btn btn-add">
              Add {copies} to {wantedIn}
            </button>
          ))}
      </AddCopies>
      <div className="mt-2 flex flex-wrap gap-2">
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

/** Adds the version being looked at to the Wishlist or Collection. */
function CatalogCardControls({ version, catalog }: { version: CatalogCard; catalog: CatalogControls }) {
  const wishlisted = catalog.wishlisted.has(catalogCardId(version));
  return (
    <div className="space-y-3">
      {wishlisted && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <p className="flex items-center gap-2 text-sm font-semibold">
            <Icon name="heart" className="h-4 w-4" filled />
            On your Wishlist
          </p>
          <button type="button" onClick={() => catalog.onRemove(version)} className="btn btn-quiet">
            Remove from Wishlist
          </button>
        </div>
      )}
      <AddCopies version={version} entries={catalog.completedOf(version)} actions={catalog.actions}>
        {(copies) =>
          !wishlisted && (
            <button type="button" onClick={() => catalog.onAdd(version, copies)} className="btn btn-add">
              <Icon name="heart" className="h-4 w-4" />
              Add to Wishlist
            </button>
          )
        }
      </AddCopies>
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
          {versionTags(v.name)
            .filter((tag) => hasVersionTag(`(${tag})`))
            .join(", ") || "Regular"}
        </span>
        <span className="block text-muted">{v.set}</span>
      </button>
      <div className="-ml-1 flex touch:ml-0 touch:block">
        <PriceLink printing={v} link={getTcgplayerLink(v, v)} cardName={v.name} />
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
    <section className="space-y-3 text-sm">
      <dl className="flex flex-wrap gap-x-6 gap-y-2">
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-muted">{label}</dt>
            <dd className="font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
      {text && <p className="max-w-prose whitespace-pre-line leading-relaxed text-text">{text}</p>}
    </section>
  );
}
