"use client";

import dynamic from "next/dynamic";
import { Loader } from "@/components/Loader";

// No SSR: see components/AppRoot.tsx.
const LeaksPage = dynamic(() => import("@/components/LeaksPage"), { ssr: false, loading: Loader });

export default function Leaks() {
  return <LeaksPage />;
}
