import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  env: {
    // Shown in the account menu while the app is in beta, so it's clear which
    // version a phone is running. Vercel builds on every push.
    BUILD_TIME: new Date().toISOString(),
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
