"use client";

import { useDeferredValue, useMemo, useState } from "react";
import sealedJson from "@/data/sealed.json";
import {
  filterSealed,
  SEALED_KINDS,
  SEALED_SORTS,
  sealedDetails,
  sealedEbayLink,
  sortSealed,
  type SealedKind,
  type SealedProduct,
  type SealedSort,
} from "@/lib/sealed";
import { usePriceChanges } from "@/lib/use-price-changes";
import { useLatestPrices } from "@/lib/use-prices";
import { useProgressiveList } from "@/lib/use-progressive-list";
import { EmptyState } from "./CardGrid";
import { DiscoverTabs } from "./DiscoverTabs";
import { CardFan } from "./Logo";
import { PageHeader } from "./PageHeader";
import { SealedPicture } from "./SealedPicture";
import { SealedPopout } from "./SealedPopout";
import { TilePrice } from "./TileInfo";
import { MultiFilterPills } from "./ui/Filters";
import { SearchBox } from "./ui/SearchBox";
import { Select } from "./ui/Select";

const PRODUCTS = sealedJson as SealedProduct[];
const KIND_OPTIONS = SEALED_KINDS.map((k) => ({ value: k.id, label: k.label }));

interface View {
  search: string;
  kinds: SealedKind[];
  sort: SealedSort;
}
const START: View = { search: "", kinds: [], sort: "newest" };
/** Kept while the app is open, so coming back from another tab finds the same list. */
let lastView = START;

export default function SealedPage() {
  const [view, setView] = useState(lastView);
  const change = (patch: Partial<View>) => {
    lastView = { ...view, ...patch };
    setView(lastView);
  };
  // Typing stays quick: the box shows each letter at once, and the products catch up after.
  const shown = useDeferredValue(view);
  const [open, setOpen] = useState<SealedProduct | null>(null);

  const latestOf = useLatestPrices();
  const changeOf = usePriceChanges();
  const priceOf = (p: SealedProduct) => latestOf?.(p.productId) ?? p.marketPrice;
  const filtered = useMemo(() => filterSealed(PRODUCTS, shown.search, shown.kinds), [shown]);
  const sorted = sortSealed(filtered, shown.sort, priceOf, (p) => changeOf(p.productId)?.percent ?? null);
  const { count, sentinel } = useProgressiveList(sorted.length, JSON.stringify(shown));

  return (
    <>
      <PageHeader
        title="Discover"
        stats={[{ value: filtered.length.toLocaleString("en-US"), label: filtered.length === 1 ? "product" : "products" }]}
      />
      <DiscoverTabs view="sealed">
        <div className="sticky top-[calc(3rem+var(--safe-top))] z-20 -mx-3 mb-2 bg-ink px-3 py-2 sm:top-[calc(3.5rem+var(--safe-top))] sm:-mx-6 sm:mb-3 sm:px-6 lg:-mx-8 lg:px-8">
          <div className="flex items-center gap-2">
            <SearchBox
              value={view.search}
              onChange={(search) => change({ search })}
              placeholder="Name or set"
              label="Search sealed products by name or set"
            />
            <Select
              label="Sort by"
              value={view.sort}
              options={SEALED_SORTS}
              onChange={(sort) => change({ sort: sort as SealedSort })}
              align="end"
              icon="sort"
            />
          </div>
          {/* One row that scrolls by itself on small screens, out to the screen's edges. */}
          <div className="pill-row -mx-3 mt-2 px-3 sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0">
            <MultiFilterPills
              label="Type"
              value={view.kinds}
              options={KIND_OPTIONS}
              onChange={(kinds) => change({ kinds: kinds as SealedKind[] })}
            />
          </div>
        </div>

        {sorted.length === 0 ? (
          <EmptyState
            title="No products match"
            icon={<CardFan className="mb-5 h-24" />}
            action={
              <button type="button" onClick={() => change({ search: "", kinds: [] })} className="btn btn-quiet">
                Clear search and types
              </button>
            }
          >
            Try a different name, like &ldquo;Romance Dawn&rdquo;, or a set, like &ldquo;OP13&rdquo;.
          </EmptyState>
        ) : (
          <>
            <div className="card-grid [--cols:2] [--gap:0.5rem] sm:[--cols:3] sm:[--gap:0.75rem] md:[--cols:4] lg:[--cols:5] xl:[--cols:6] min-[112rem]:[--cols:7]">
              {sorted.slice(0, count).map((p) => (
                <article key={p.productId} className="tile square-tile">
                  <SealedPicture product={p} />
                  <div className="mt-2">
                    <button
                      type="button"
                      onClick={() => setOpen(p)}
                      title={p.name}
                      className="tile-open block w-full text-left text-sm font-bold leading-[1.15rem]"
                    >
                      <span className="line-clamp-3 [overflow-wrap:anywhere]">{p.name}</span>
                    </button>
                    <p className="mt-0.5 truncate text-xs leading-4 text-muted">{sealedDetails(p)}</p>
                  </div>
                  <TilePrice
                    price={priceOf(p)}
                    change={changeOf(p.productId)}
                    link={{ url: `https://www.tcgplayer.com/product/${p.productId}`, label: "View on TCGplayer" }}
                    ebay={sealedEbayLink(p)}
                    name={p.name}
                  />
                </article>
              ))}
            </div>
            {sentinel}
          </>
        )}
      </DiscoverTabs>
      {open && <SealedPopout key={open.productId} product={open} onClose={() => setOpen(null)} />}
    </>
  );
}
