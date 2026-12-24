import type { Metadata, Viewport } from "next";
import { Lato } from "next/font/google";
import { AppRoot } from "@/components/AppRoot";
import { INSTALL_SCRIPT } from "@/lib/install-script";
import { THEME_SCRIPT } from "@/lib/theme";
import "./globals.css";

const lato = Lato({ variable: "--font-lato", subsets: ["latin"], weight: ["400", "700", "900"] });

const description = "Track your One Piece TCG collection, buylist and decks, with prices from TCGplayer.";

export const metadata: Metadata = {
  // Vercel's production address, so shared previews link to the real site.
  metadataBase: process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? new URL(`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`)
    : null,
  title: { default: "Ynotlist", template: "%s · Ynotlist" },
  description,
  openGraph: { type: "website", siteName: "Ynotlist", title: "Ynotlist", description },
  twitter: { card: "summary_large_image", title: "Ynotlist", description },
  // Opened from an iPhone's home screen: full screen, the page running up under
  // a see-through status bar with white text. The solid "black" style leaves a
  // gap under the bottom nav on recent iPhones. See the status bar strip below.
  appleWebApp: { capable: true, title: "Ynotlist", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  themeColor: "#0a0a0a",
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // THEME_SCRIPT sets data-theme before React loads, which React would warn about.
    <html lang="en" className={`${lato.variable} antialiased`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: INSTALL_SCRIPT }} />
      </head>
      <body className="flex min-h-svh flex-col">
        {/* Fills the status bar's area in the home screen app (0 tall in a browser
            tab), dark in both themes since the status bar's text is white. A real
            element pinned to the top, so iOS takes its color for the status bar
            instead of blurring what's under it. The page starts below it. */}
        <div aria-hidden="true" className="fixed inset-x-0 top-0 z-45 h-(--safe-top) bg-status-bar" />
        <AppRoot>{children}</AppRoot>
      </body>
    </html>
  );
}
