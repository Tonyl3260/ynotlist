import type { Metadata } from "next";

// Says what the page is without naming whose it is: the lists load in the browser.
const description = "Cards a collector shared from Ynotlist: what they want, and what they already have.";

// A segment's openGraph and twitter replace the root's whole, so everything is
// set again here, and the preview images sit beside this file.
export const metadata: Metadata = {
  title: "Shared cards",
  description,
  openGraph: { type: "website", siteName: "Ynotlist", title: "Shared cards on Ynotlist", description },
  twitter: { card: "summary_large_image", title: "Shared cards on Ynotlist", description },
};

export default function ShareLayout({ children }: LayoutProps<"/share">) {
  return children;
}
