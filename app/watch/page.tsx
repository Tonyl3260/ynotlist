"use client";

import dynamic from "next/dynamic";
import { Loader } from "@/components/Loader";

// No SSR: see components/AppRoot.tsx.
const MarketWatchPage = dynamic(() => import("@/components/MarketWatchPage"), { ssr: false, loading: Loader });

export default function MarketWatchRoute() {
  return <MarketWatchPage />;
}
