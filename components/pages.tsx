"use client";

import dynamic from "next/dynamic";
import { Loader } from "./Loader";

// Every page, loaded in the browser only (see AppRoot.tsx). They're here because
// `ssr: false` needs a client file, and a page's title needs a server one.

export const DiscoverPage = dynamic(() => import("./CatalogPageContent"), { ssr: false, loading: Loader });
export const SealedPage = dynamic(() => import("./SealedPage"), { ssr: false, loading: Loader });
export const LeaksPage = dynamic(() => import("./LeaksPage"), { ssr: false, loading: Loader });
export const OwnedPage = dynamic(() => import("./OwnedPage"), { ssr: false, loading: Loader });
export const WantedPage = dynamic(() => import("./WantedPage"), { ssr: false, loading: Loader });
export const DecksPage = dynamic(() => import("./DecksPage"), { ssr: false, loading: Loader });
export const MarketWatchPage = dynamic(() => import("./MarketWatchPage"), { ssr: false, loading: Loader });
export const NotificationsPage = dynamic(() => import("./NotificationsPage"), { ssr: false, loading: Loader });
export const StatsPage = dynamic(() => import("./StatsPage"), { ssr: false, loading: Loader });
export const SettingsPage = dynamic(() => import("./SettingsPage"), { ssr: false, loading: Loader });
