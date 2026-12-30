import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  env: {
    // Shown in the account menu while the app is in beta, so it's clear which
    // version a phone is running. Vercel builds on every push.
    BUILD_TIME: new Date().toISOString(),
  },
  // Firebase's Google sign-in pages, served from this site so signing in from
  // the home screen app can go to Google and back in the same window (see
  // lib/auth-context.tsx). Used once NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN is set to
  // this site's address.
  async rewrites() {
    const firebase = `https://${process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "ynotlist"}.firebaseapp.com`;
    return [
      { source: "/__/auth/:path*", destination: `${firebase}/__/auth/:path*` },
      { source: "/__/firebase/:path*", destination: `${firebase}/__/firebase/:path*` },
    ];
  },
  // Addresses from before the pages were renamed. Bookmarks and old links still work.
  async redirects() {
    return [
      { source: "/catalog", destination: "/", permanent: true },
      { source: "/completed", destination: "/collection", permanent: true },
      { source: "/portfolio", destination: "/collection/performance", permanent: true },
      { source: "/missing", destination: "/buylist/playset", permanent: true },
      { source: "/watch", destination: "/market-watch", permanent: true },
      ...["matchups", "mulligan"].map((view) => ({
        source: "/decks",
        has: [{ type: "query" as const, key: "view", value: view }],
        destination: `/decks/${view}`,
        permanent: true,
      })),
    ];
  },
  async headers() {
    return [
      {
        // The service worker checks for a new version on every visit.
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
        ],
      },
    ];
  },
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    // Every page renders inside AppRoot (ssr: false), so the dev-only instant
    // navigation check can never see one and always errors. Only run it for
    // segments that export `instant` themselves.
    instantInsights: { validationLevel: "manual-warning" },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
      // The rank sim data in data/matchups is imported as text and read by lib/matchups.ts.
      "*.csv": {
        type: "raw",
      },
    },
  },
};

export default nextConfig;
