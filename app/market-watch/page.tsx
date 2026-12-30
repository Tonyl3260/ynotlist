import type { Metadata } from "next";
import { MarketWatchPage } from "@/components/pages";

export const metadata: Metadata = { title: "Market Watch" };

export default function Page() {
  return <MarketWatchPage />;
}
