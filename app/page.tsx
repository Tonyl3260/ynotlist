import type { Metadata } from "next";
import { DiscoverPage } from "@/components/pages";

// The layout's title template doesn't reach a page beside it.
export const metadata: Metadata = { title: { absolute: "Discover · Ynotlist" } };

/** Discover is the landing page. */
export default function Page() {
  return <DiscoverPage />;
}
