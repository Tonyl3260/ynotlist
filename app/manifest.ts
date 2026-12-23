import type { MetadataRoute } from "next";

/** What a phone or computer needs to install Ynotlist as an app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Ynotlist",
    short_name: "Ynotlist",
    description: "Track your One Piece TCG collection, buylist and decks, with prices from TCGplayer.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "any",
    theme_color: "#0A0A0A",
    background_color: "#0A0A0A",
    categories: ["games", "utilities"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      // Full bleed, for Android to crop to the phone's icon shape.
      { src: "/icons/maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
    ],
  };
}
