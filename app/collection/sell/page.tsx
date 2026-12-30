import type { Metadata } from "next";
import { OwnedPage } from "@/components/pages";

export const metadata: Metadata = { title: "Sell" };

export default function Page() {
  return <OwnedPage view="sell" />;
}
