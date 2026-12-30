import type { Metadata } from "next";
import { SealedPage } from "@/components/pages";

export const metadata: Metadata = { title: "Sealed" };

export default function Page() {
  return <SealedPage />;
}
