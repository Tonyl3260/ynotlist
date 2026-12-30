import type { Metadata } from "next";
import { WantedPage } from "@/components/pages";

export const metadata: Metadata = { title: "Buylist" };

export default function Page() {
  return <WantedPage view="aa_wishlist" />;
}
