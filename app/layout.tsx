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
  // Opened from an iPhone's home screen. The status bar stays opaque, and iOS
  // tints it from the header. Not "black-translucent": on iOS 26 that blurs
  // the top of the page under the status bar, and makes the app a status bar
  // short of the screen, leaving a gap under the tab bar (WebKit bugs 301994,
  // 301108). An installed icon keeps the style it was added with.
  appleWebApp: { capable: true, title: "Ynotlist", statusBarStyle: "default" },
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
        <AppRoot>{children}</AppRoot>
      </body>
    </html>
  );
}
