"use client";

import { RotateCw, WifiOff } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";

import { IconAction } from "@ui/icon-action";

/**
 * Registers the service worker (public/sw.js) in production builds. It makes
 * the app installable and shows an offline page instead of the browser's error.
 * Skipped in development so cached build files never get in the way.
 */
export function ServiceWorker() {
  useEffect(() => {
    if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch((error) => console.error("Service worker registration failed", error));
  }, []);
  return null;
}

function subscribeOnline(update: () => void) {
  window.addEventListener("online", update);
  window.addEventListener("offline", update);
  return () => {
    window.removeEventListener("online", update);
    window.removeEventListener("offline", update);
  };
}

export function OfflineBanner() {
  const offline = useSyncExternalStore(subscribeOnline, () => !navigator.onLine);
  if (!offline) return null;
  return (
    <div role="status" className="fixed inset-x-0 top-2 z-[110] flex justify-center px-4">
      <p className="flex items-center gap-2 rounded-full border border-amber-300 bg-amber-50 px-4 py-2 text-sm font-medium text-amber-900 shadow-md dark:border-amber-400/50 dark:bg-amber-950 dark:text-amber-200">
        <WifiOff className="size-4 shrink-0" />
        You&apos;re offline. Reconnect before saving changes.
      </p>
    </div>
  );
}

/** Reload button in the top bar, on every screen size: installed apps have no browser toolbar, and it is handy everywhere. */
export function RefreshButton() {
  const [spinning, setSpinning] = useState(false);
  return <IconAction label="Refresh" icon={RotateCw} className="size-9" pending={spinning} onClick={() => { setSpinning(true); window.location.reload(); }} />;
}
