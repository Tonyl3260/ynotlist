"use client";

import { useState } from "react";
import { todayUtc } from "@/lib/price-history";
import { SEALED_SET, sealedDetails, sealedEbayLink, type SealedProduct } from "@/lib/sealed";
import { formatMoney } from "@/lib/tcgplayer";
import { formatDate } from "@/lib/use-amounts";
import { useLatestFile, useLatestPrices } from "@/lib/use-prices";
import { MarketWatch } from "./MarketWatch";
import { PriceHistory } from "./PriceHistory";
import { SealedPicture } from "./SealedPicture";
import { Icon } from "./ui/icons";
import { Modal } from "./ui/Modal";

/** A sealed product's picture, price and links, laid out like the card popout. */
export function SealedPopout({ product, onClose }: { product: SealedProduct; onClose: () => void }) {
  // Swaps everything under the title for the price history.
  const [showPrices, setShowPrices] = useState(false);
  const latest = useLatestPrices()?.(product.productId) ?? null;
  const price = latest ?? product.marketPrice;
  const { productId, name, releasedOn } = product;
  const low = useLatestFile()?.low;
  const lowCents = low?.prices[productId];
  const lowPrice = low ? (lowCents === undefined ? null : lowCents / 100) : product.lowPrice;

  if (showPrices) {
    return (
      <Modal title={name} description={sealedDetails(product)} width="sm:max-w-4xl" onClose={onClose}>
        <button type="button" autoFocus onClick={() => setShowPrices(false)} className="btn btn-quiet mb-4">
          <Icon name="chevron" className="h-4 w-4 rotate-90 text-muted" />
          Back to product
        </button>
        <PriceHistory card={{ productId, set: SEALED_SET }} />
      </Modal>
    );
  }

  const facts = [
    { label: "Set", value: product.set && `${product.set} ${product.setName}` },
    {
      label: releasedOn && releasedOn > todayUtc() ? "Comes out" : "Released",
      value: releasedOn && formatDate(releasedOn),
    },
  ].filter((f) => f.value);

  return (
    <Modal title={name} description={sealedDetails(product)} width="sm:max-w-2xl" onClose={onClose}>
      <div className="grid grid-cols-[42%_1fr] gap-4 sm:grid-cols-[17rem_1fr] sm:gap-7">
        <SealedPicture product={product} alt={name} />
        <div className="min-w-0 space-y-3">
          <div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <p className="text-3xl font-black leading-none max-sm:text-2xl max-sm:leading-none max-[22rem]:text-lg max-[22rem]:leading-none">
                {price === null ? "No price" : formatMoney(price)}
              </p>
              <MarketWatch
                key={productId}
                // Where a card's number goes in lists and emails, a product says what it is.
                card={{ productId, name, cardNumber: sealedDetails(product), imageUrl: product.imageUrl ?? "" }}
                catalogPrice={product.marketPrice}
              />
            </div>
            {lowPrice !== null && (
              <p className="mt-1 text-xs text-muted">
                Low {formatMoney(lowPrice)} <span className="whitespace-nowrap">on {formatDate(low?.date ?? product.priceDate)}</span>
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-2 max-sm:flex-col max-sm:*:px-3">
            <a
              href={`https://www.tcgplayer.com/product/${productId}`}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="View on TCGplayer"
              title="View on TCGplayer"
              className="btn btn-quiet"
            >
              <Icon name="external" className="h-4 w-4 text-muted" />
              TCGplayer
            </a>
            <a
              href={sealedEbayLink(product).url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Sold on eBay"
              title="Sold on eBay"
              className="btn btn-quiet"
            >
              <Icon name="external" className="h-4 w-4 text-muted" />
              Sold on eBay
            </a>
            <button type="button" onClick={() => setShowPrices(true)} className="btn btn-quiet">
              <Icon name="chart" className="h-4 w-4 text-muted" />
              Price history
            </button>
          </div>
        </div>
        {facts.length > 0 && (
          <dl className="col-span-full grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 border-t border-line pt-4 text-sm">
            {facts.map((f) => (
              <div key={f.label} className="col-span-full grid grid-cols-subgrid">
                <dt className="text-muted">{f.label}</dt>
                <dd className="font-semibold">{f.value}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </Modal>
  );
}
