import type { ReactNode } from "react";
import { isDonNumber, PROMO_SET } from "@/lib/blocks";
import { plainTitle, versionOf } from "@/lib/portfolio";
import { formatMoney, type TcgplayerLink } from "@/lib/tcgplayer";
import type { CatalogCard } from "@/lib/types";
import { changeTone, signedMoney, signedPercent } from "@/lib/use-amounts";
import { CHANGE_DAYS, type PriceChange } from "@/lib/use-price-changes";
import { PlaysetMeter } from "./PlaysetMeter";
import { QuantityInput } from "./QuantityInput";
import { Icon } from "./ui/icons";
import { Menu, type MenuItem } from "./ui/Menu";

/* The parts under a card's picture, shared by every card tile. */

/** Copies owned out of the copies it takes, as pips and as a number. */
export function TileMeter({ owned, total, label }: { owned: number; total: number; label: string }) {
  return (
    <div title={label} className="mt-2 flex items-center gap-2 text-xs leading-none text-muted touch:text-[0.6875rem]">
      <div className="flex-1">
        <PlaysetMeter owned={owned} total={total} label={label} />
      </div>
      <span aria-hidden="true">
        {owned}/{total}
      </span>
    </div>
  );
}

/** Name, set, rarity and number, then the version. */
export function TileInfo({
  name,
  number,
  printing,
  onOpen,
}: {
  /** With its version tags, like "Sabo (120) (SP)". */
  name: string;
  number: string | undefined;
  /** Null for a saved card with no match in the catalog. */
  printing: CatalogCard | null;
  /** Makes the whole tile open the card. */
  onOpen?: () => void;
}) {
  const title = <span className="line-clamp-2 [overflow-wrap:anywhere]">{printing ? plainTitle(name) : name}</span>;
  const titleClass = "block w-full text-left text-sm font-bold leading-[1.15rem] touch:text-xs touch:leading-4";
  const set = printing && (printing.set === PROMO_SET ? printing.setName : `${printing.set} ${printing.setName}`);
  // DON!! cards have no number of their own.
  const shownNumber = number && isDonNumber(number) ? null : number || "No number";
  return (
    <div className="mt-2 touch:mt-1.5">
      {onOpen ? (
        <button type="button" onClick={onOpen} title={name} className={`tile-open ${titleClass}`}>
          {title}
        </button>
      ) : (
        <p title={name} className={titleClass}>
          {title}
        </p>
      )}
      <div className="mt-0.5 text-xs leading-4 text-muted touch:text-[0.6875rem]">
        {set && (
          <p title={set} className="truncate">
            {set}
          </p>
        )}
        <p className="truncate">{[printing?.rarity, shownNumber].filter(Boolean).join(" • ")}</p>
        {printing && <p className="truncate">{versionOf(printing.name)}</p>}
      </div>
    </div>
  );
}

/**
 * Market price, which opens the card on TCGplayer, its change over the last
 * week, and the tile's round button. Follows the card's details closely; any
 * spare height in a row of tiles goes below it.
 */
export function TilePrice({
  price,
  change,
  link,
  ebay = null,
  name,
  children,
}: {
  price: number | null;
  change: PriceChange | null;
  link: TcgplayerLink | null;
  /** Used instead of `link` when there's no price. */
  ebay?: { url: string; label: string } | null;
  name: string;
  children?: ReactNode;
}) {
  const cents = change ? Math.round(change.amount * 100) : 0;
  const priceText = price === null ? "No price" : formatMoney(price);
  const shown = (
    <>
      <span className={`truncate ${price === null ? "text-sm text-muted touch:text-xs" : ""}`}>{priceText}</span>
      {cents !== 0 && (
        // Phones leave the price little room; the colored change under it already shows the direction.
        <Icon
          name={cents > 0 ? "up" : "down"}
          className={`h-3.5 w-3.5 shrink-0 touch:hidden ${cents > 0 ? "text-gain" : "text-loss"}`}
        />
      )}
    </>
  );
  const priceClass = "relative flex h-5 w-fit max-w-full items-center gap-0.5 font-bold touch:text-sm touch:tracking-tight";
  const ebayLink = price === null ? ebay : null;
  return (
    // On phones, where tiles are narrow, the button and its amount get their own row, at the bottom of the tile.
    <div className="flex items-center justify-between gap-1 pt-1.5 touch:flex-1 touch:flex-col touch:items-stretch">
      <div className="min-w-0 flex-1 touch:flex-none">
        {link && !ebayLink ? (
          <a
            href={link.url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${priceText}. ${link.label}: ${name}`}
            title={link.label}
            // The ::after makes the tap area 44px.
            className={`${priceClass} z-10 underline-offset-2 hover:underline touch:after:absolute touch:after:-inset-y-3 touch:after:inset-x-0`}
          >
            {shown}
          </a>
        ) : (
          <p className={priceClass}>{shown}</p>
        )}
        {ebayLink ? (
          <a
            href={ebayLink.url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${ebayLink.label}: ${name}`}
            // The ::after makes the tap area 44px.
            className="relative z-10 block w-fit whitespace-nowrap text-xs leading-3.5 text-link underline-offset-2 hover:underline touch:text-[0.6875rem] touch:after:absolute touch:after:-inset-x-1 touch:after:-bottom-2 touch:after:-top-5.5"
          >
            {ebayLink.label}
          </a>
        ) : (
          <p
            title={change ? `Change over the last ${CHANGE_DAYS} days` : undefined}
            className={`flex min-h-3.5 flex-wrap content-start gap-x-1 overflow-hidden text-[0.6875rem] leading-3.5 ${changeTone(change?.amount ?? 0)}`}
          >
            {change && (
              <>
                <span>{signedMoney(change.amount)}</span>
                <span>({signedPercent(change.percent)})</span>
                <span className="sr-only">in {CHANGE_DAYS} days</span>
              </>
            )}
          </p>
        )}
      </div>
      {children}
    </div>
  );
}

const BUTTON =
  // The ::after makes the tap area 44px.
  "press relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-accent text-link hover:bg-accent hover:text-on-accent aria-expanded:bg-accent aria-expanded:text-on-accent disabled:opacity-50 touch:after:absolute touch:after:-inset-1.5";

/** How many copies the button after it adds. Beside the button. */
export function TileAmount({
  value,
  onChange,
  children,
}: {
  value: number;
  onChange: (value: number) => void;
  children: ReactNode;
}) {
  return (
    <div className="flex shrink-0 items-center gap-1.5 touch:mt-auto touch:gap-2">
      <QuantityInput
        value={value}
        min={1}
        max={999}
        onCommit={onChange}
        label="Copies to add"
        // 16px on phones stops iOS from zooming in on focus. The see-through border there makes the tap area 44px.
        className="relative z-20 h-8 w-9 rounded-md border border-line bg-raised text-sm font-semibold hover:bg-hover touch:h-11 touch:w-auto touch:min-w-0 touch:flex-1 touch:rounded-xl touch:border-x-0 touch:border-y-6 touch:border-transparent touch:bg-clip-padding touch:text-base"
      />
      {children}
    </div>
  );
}

/** The round teal + beside the price, for a card with one place to add it. */
export function TileAddButton({ label, title, onClick }: { label: string; title: string; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} title={title} onClick={onClick} className={BUTTON}>
      <Icon name="plus" className="h-4 w-4" />
    </button>
  );
}

/** The round teal + beside the price, with a choice of where to add the card. */
export function TileAddMenu({ label, items }: { label: string; items: MenuItem[] }) {
  return (
    <Menu label={label} items={items} className={BUTTON}>
      <Icon name="plus" className="h-4 w-4" />
    </Menu>
  );
}
