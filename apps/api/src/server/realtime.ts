import { createHmac } from "node:crypto";
import { EventEmitter } from "node:events";

const local = globalThis as typeof globalThis & { outlettEvents?: EventEmitter };
const events = local.outlettEvents ??= new EventEmitter().setMaxListeners(0);

function cloudflare() {
  const url = process.env.OUTLETT_REALTIME_URL;
  const secret = process.env.OUTLETT_REALTIME_SECRET;
  if (!url || !secret) return null;
  return { url, sign: (value: string) => createHmac("sha256", secret).update(value).digest("hex") };
}

export function outletEventSocket(outletId: string) {
  const relay = cloudflare();
  if (!relay) return null;
  const expires = Date.now() + 45_000;
  const url = new URL(`/listen/${outletId}`, relay.url);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  url.searchParams.set("expires", String(expires));
  url.searchParams.set("signature", relay.sign(`listen:${outletId}:${expires}`));
  return url.href;
}

export async function publishOutletChange(outletId: string) {
  events.emit(outletId);
  const relay = cloudflare();
  if (!relay) return;
  try {
    const response = await fetch(new URL(`/publish/${outletId}`, relay.url), {
      method: "POST",
      headers: { "X-Outlett-Signature": relay.sign(`publish:${outletId}`) },
      signal: AbortSignal.timeout(1_500),
    });
    if (!response.ok) console.error("Realtime publish returned", response.status);
  } catch (error) {
    console.error("Realtime publish failed", error);
  }
}

export function outletEventStream(outletId: string, signal: AbortSignal) {
  const encoder = new TextEncoder();
  let cleanup: (() => void) | undefined;
  return new Response(new ReadableStream<Uint8Array>({
    start(controller) {
      const write = (line: string) => controller.enqueue(encoder.encode(line));
      const changed = () => write("data: changed\n\n");
      const heartbeat = setInterval(() => write(": heartbeat\n\n"), 20_000);
      const expire = setTimeout(() => { cleanup?.(); controller.close(); }, 5 * 60_000);
      const abort = () => { cleanup?.(); controller.close(); };
      cleanup = () => {
        events.off(outletId, changed);
        clearInterval(heartbeat);
        clearTimeout(expire);
        signal.removeEventListener("abort", abort);
      };
      events.on(outletId, changed);
      signal.addEventListener("abort", abort, { once: true });
      if (signal.aborted) abort();
      else write(": connected\n\n");
    },
    cancel() { cleanup?.(); },
  }), { headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-store, no-transform", "X-Accel-Buffering": "no" } });
}
