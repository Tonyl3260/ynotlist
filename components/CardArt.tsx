"use client";

/** Marks the image as ready to show. Set on the element directly, so tiles don't re-render as art arrives. */
function reveal(img: HTMLImageElement) {
  img.dataset.loaded = "";
}

/** A tile's card art: loads when nearly on screen and fades in once it's ready. */
export function CardArt({ src }: { src: string | undefined }) {
  return (
    <div className="tile-art">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        ref={(img) => {
          // Cached images can finish before onLoad is attached.
          if (img?.complete) reveal(img);
        }}
        src={src}
        alt=""
        loading="lazy"
        decoding="async"
        onLoad={(e) => reveal(e.currentTarget)}
        onError={(e) => reveal(e.currentTarget)}
      />
    </div>
  );
}
