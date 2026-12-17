"use client";

import dynamic from "next/dynamic";
import { Loader } from "./Loader";

// The whole app sits behind Firebase client auth (popups, clipboard, etc.),
// so there's nothing meaningful to server-render — skip SSR to avoid
// initializing the Firebase client SDK during the build.
export const AppRoot = dynamic(() => import("./AppFrame"), { ssr: false, loading: Loader });
