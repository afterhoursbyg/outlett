import { useEffect } from "react";
import { io } from "socket.io-client";
import { apiOrigin } from "./origin";

type BillingChange = "orders" | "menu";
type BillingMode = "pos" | "captain";

export function useOutletEvents(outletSlug: string, mode: BillingMode, invalidate: (change?: BillingChange) => void) {
  useEffect(() => {
    const socket = io(apiOrigin, {
      auth: { outletSlug, mode },
      withCredentials: true,
      transports: ["websocket", "polling"],
      tryAllTransports: true,
      autoConnect: false,
      reconnectionDelayMax: 15_000,
    });
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let retryDelay = 1_000;

    socket.on("connect", () => {
      retryDelay = 1_000;
      invalidate();
    });
    socket.on("billing:changed", invalidate);
    socket.on("connect_error", (error: Error & { data?: { status?: number } }) => {
      // Socket.IO handles transport retries. Middleware rejections need an explicit retry.
      if (socket.active || (error.data?.status && error.data.status < 500)) return;
      retryTimer = setTimeout(() => socket.connect(), retryDelay);
      retryDelay = Math.min(retryDelay * 2, 15_000);
    });
    socket.connect();

    return () => {
      clearTimeout(retryTimer);
      socket.removeAllListeners();
      socket.disconnect();
    };
  }, [outletSlug, mode, invalidate]);
}
