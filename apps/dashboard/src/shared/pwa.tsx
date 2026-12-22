"use client";

import { RotateCw } from "lucide-react";
import { useEffect, useState } from "react";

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

/** Reload button in the top bar, on every screen size: installed apps have no browser toolbar, and it is handy everywhere. */
export function RefreshButton() {
  const [spinning, setSpinning] = useState(false);
  return <IconAction label="Refresh" icon={RotateCw} className="size-9" pending={spinning} onClick={() => { setSpinning(true); window.location.reload(); }} />;
}
