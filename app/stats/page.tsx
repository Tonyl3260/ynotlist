"use client";

import dynamic from "next/dynamic";
import { Loader } from "@/components/Loader";

// No SSR: see components/AppRoot.tsx.
const StatsPage = dynamic(() => import("@/components/StatsPage"), { ssr: false, loading: Loader });

export default function StatsRoute() {
  return <StatsPage />;
}
