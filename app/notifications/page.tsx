"use client";

import dynamic from "next/dynamic";
import { Loader } from "@/components/Loader";

// No SSR: see components/AppRoot.tsx.
const NotificationsPage = dynamic(() => import("@/components/NotificationsPage"), { ssr: false, loading: Loader });

export default function NotificationsRoute() {
  return <NotificationsPage />;
}
