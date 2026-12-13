import { DurableObject } from "cloudflare:workers";

const encoder = new TextEncoder();
const outletId = /^[a-f0-9-]{36}$/i;
const signatureBytes = (hex) => Uint8Array.from(hex.match(/../g) ?? [], (part) => Number.parseInt(part, 16));

async function authorized(secret, text, signature) {
  if (!secret || !/^[a-f0-9]{64}$/.test(signature ?? "")) return false;
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  return crypto.subtle.verify("HMAC", key, signatureBytes(signature), encoder.encode(text));
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const [, action, room, ...rest] = url.pathname.split("/");
    if (rest.length || !outletId.test(room ?? "")) return new Response(null, { status: 404 });
    if (action === "publish" && request.method === "POST") {
      if (!await authorized(env.REALTIME_SECRET, `publish:${room}`, request.headers.get("X-Outlett-Signature"))) return new Response(null, { status: 403 });
    } else if (action === "listen" && request.headers.get("Upgrade") === "websocket") {
      const expires = Number(url.searchParams.get("expires"));
      if (!Number.isSafeInteger(expires) || expires <= Date.now() || expires > Date.now() + 60_000 ||
        !await authorized(env.REALTIME_SECRET, `listen:${room}:${expires}`, url.searchParams.get("signature"))) return new Response(null, { status: 403 });
    } else {
      return new Response(null, { status: 404 });
    }
    return env.OUTLET_EVENTS.getByName(room).fetch(request);
  },
};

export class OutletEvents extends DurableObject {
  async fetch(request) {
    if (request.method === "POST") {
      for (const socket of this.ctx.getWebSockets()) {
        try {
          if (socket.deserializeAttachment() < Date.now()) socket.close(1000, "Renew connection");
          else socket.send("changed");
        } catch (error) { console.warn("Could not deliver change to a socket", error); }
      }
      return new Response(null, { status: 204 });
    }
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment(Date.now() + 15 * 60_000);
    return new Response(null, { status: 101, webSocket: client });
  }

  webSocketMessage(socket) {
    socket.close(1008, "Receive only");
  }
}
