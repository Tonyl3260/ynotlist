"use client";

import dynamic from "next/dynamic";
import { Loader } from "./Loader";

// The whole app sits behind Firebase client auth (popups, clipboard, etc.),
// so there's nothing meaningful to server-render — skip SSR to avoid
// initializing the Firebase client SDK during the build.
// Waits for today's prices too, but never long: without them it opens with the
// ones that come with the catalog.
export const AppRoot = dynamic(
  async () => {
    const [frame] = await Promise.all([
      import("./AppFrame"),
      import("@/lib/use-prices").then((m) => m.updateCatalogPrices(3000)),
    ]);
    return frame;
  },
  { ssr: false, loading: Loader }
);
