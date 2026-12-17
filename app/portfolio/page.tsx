"use client";

import dynamic from "next/dynamic";
import { Loader } from "@/components/Loader";

// No SSR: see components/AppRoot.tsx.
const PortfolioPage = dynamic(() => import("@/components/PortfolioPage"), { ssr: false, loading: Loader });

export default function PortfolioRoute() {
  return <PortfolioPage />;
}
