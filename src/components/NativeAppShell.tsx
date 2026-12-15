"use client";

// App-only behaviour (Android/iOS).

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { App } from "@capacitor/app";
import { isNativeApp } from "@/lib/platform";
import { isNativePushAvailable, listenForNativePushTaps } from "@/lib/nativePush";
import { appRouteFromLink } from "@/lib/routes";

/**
 * Android back button: back in history, or leave the app from the first screen.
 * Tapping a push notification opens its screen. Renders nothing.
 */
export default function NativeAppShell() {
  const router = useRouter();

  useEffect(() => {
    if (!isNativeApp()) return;
    const handle = App.addListener("backButton", ({ canGoBack }) => {
      if (canGoBack) window.history.back();
      else void App.exitApp();
    });
    return () => {
      void handle.then((h) => h.remove());
    };
  }, []);

  useEffect(() => {
    if (!isNativePushAvailable()) return;
    return listenForNativePushTaps((link) => {
      router.push(appRouteFromLink(link) ?? "/notifications");
    });
  }, [router]);

  return null;
}

/**
 * Call from the home page. Capacitor serves the root index.html for any path
 * without a file extension, so opening /explore/ directly (cold start or full
 * reload) renders the home page at that URL. When that happens, navigate
 * client-side to the real route, which Next loads from its exported files.
 */
export function useNativeDeepRouteFix() {
  const router = useRouter();
  useEffect(() => {
    if (!isNativeApp()) return;
    const { pathname, search, hash } = window.location;
    if (pathname !== "/" && pathname !== "/index.html") {
      router.replace(pathname + search + hash);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
