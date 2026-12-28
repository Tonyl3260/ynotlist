"use client";

import dynamic from "next/dynamic";
import { Loader } from "@/components/Loader";

// No SSR: see components/AppRoot.tsx.
const SealedPage = dynamic(() => import("@/components/SealedPage"), { ssr: false, loading: Loader });

export default function Sealed() {
  return <SealedPage />;
}
