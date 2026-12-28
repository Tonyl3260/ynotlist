"use client";

import dynamic from "next/dynamic";
import { Loader } from "@/components/Loader";

// No SSR: see components/AppRoot.tsx.
const OwnedPage = dynamic(() => import("@/components/OwnedPage"), { ssr: false, loading: Loader });

/** Portfolio is part of Collection now. This keeps its old address working. */
export default function PortfolioRoute() {
  return <OwnedPage key="performance" initialView="performance" />;
}
