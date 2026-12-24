"use client";

import { usePathname } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { AuthProvider, useAuth } from "@/lib/auth-context";
import { CollectionProvider } from "@/lib/collection-context";
import { MarketWatchProvider } from "@/lib/market-watch-context";
import { ProfileProvider } from "@/lib/profile-context";
import { registerServiceWorker } from "@/lib/pwa";
import { watchTheme } from "@/lib/theme";
import { ToastProvider } from "@/lib/toast-context";
import { AppNav } from "./AppNav";
import { CardFormProvider } from "./CardFormProvider";
import { Loader } from "./Loader";
import { SharePublisher } from "./SharePublisher";
import { SignIn } from "./SignIn";

/** Auth, data and navigation shared by every page, so moving between them keeps it all in place. */
function Gate({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <Loader />;
  if (!user) return <SignIn />;
  return (
    <ProfileProvider key={user.uid} uid={user.uid}>
      <CollectionProvider uid={user.uid}>
        <SharePublisher />
        <MarketWatchProvider uid={user.uid}>
          <CardFormProvider>
            {/* For keyboards. Hidden in place rather than moved off screen, so a
                taller status bar can't bring it into view; a tap never shows it. */}
            <a
              href="#main"
              className="btn btn-primary pointer-events-none fixed left-3 top-[calc(0.5rem+var(--safe-top))] z-50 opacity-0 focus-visible:pointer-events-auto focus-visible:opacity-100"
            >
              Skip to cards
            </a>
            <AppNav />
            <main
              id="main"
              tabIndex={-1}
              // On phones, room for the tab bar (4rem, its border, and the home indicator's inset) plus a gap.
              className="mx-auto w-full max-w-[110rem] flex-1 px-3 pb-[calc(5rem+env(safe-area-inset-bottom))] outline-none sm:px-6 sm:pb-12 lg:px-8"
            >
              {children}
            </main>
          </CardFormProvider>
        </MarketWatchProvider>
      </CollectionProvider>
    </ProfileProvider>
  );
}

export default function AppFrame({ children }: { children: ReactNode }) {
  useEffect(watchTheme, []);
  useEffect(registerServiceWorker, []);
  // Sharing links work without signing in.
  const isPublic = usePathname() === "/share";
  return (
    <AuthProvider>
      <ToastProvider>
        {isPublic ? children : <Gate>{children}</Gate>}
      </ToastProvider>
    </AuthProvider>
  );
}
