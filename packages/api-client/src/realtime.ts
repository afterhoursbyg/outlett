import { useEffect } from "react";
import { ApiError, apiJson } from "./index";

export function useOutletEvents(outletSlug: string, invalidate: () => void) {
  useEffect(() => {
    const path = `/api/outlet/${encodeURIComponent(outletSlug)}/events`;
    const controller = new AbortController();
    let transport: EventSource | WebSocket | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let retry = 1_000;

    function connected() {
      retry = 1_000;
      invalidate();
    }
    function reconnect() {
      if (controller.signal.aborted) return;
      clearTimeout(timer);
      timer = setTimeout(() => void connect(), retry);
      retry = Math.min(15_000, retry * 2);
    }
    async function connect() {
      try {
        const { socket } = await apiJson<{ socket: string | null }>(`${path}/ticket`, { signal: controller.signal });
        if (controller.signal.aborted) return;
        if (!socket) {
          const source = new EventSource(path);
          transport = source;
          source.onopen = connected;
          source.onmessage = invalidate;
          return;
        }
        const ws = new WebSocket(socket);
        transport = ws;
        ws.onopen = () => {
          connected();
          timer = setTimeout(() => ws.close(), 10 * 60_000);
        };
        ws.onmessage = invalidate;
        ws.onclose = reconnect;
      } catch (error) {
        if (error instanceof ApiError && error.status < 500) return;
        reconnect();
      }
    }

    void connect();
    return () => {
      controller.abort();
      clearTimeout(timer);
      transport?.close();
    };
  }, [outletSlug, invalidate]);
}
