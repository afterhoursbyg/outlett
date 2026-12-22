import { WifiOff } from "lucide-react";
import { useSyncExternalStore } from "react";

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
      <p className="flex items-center gap-2 rounded-full border border-amber-300 bg-amber-50 px-4 py-2 text-sm font-medium text-amber-900 shadow-md">
        <WifiOff className="size-4 shrink-0" />
        You&apos;re offline. Reconnect before saving changes.
      </p>
    </div>
  );
}
