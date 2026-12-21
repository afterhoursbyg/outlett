import type { Server as HttpServer } from "node:http";
import { Server } from "socket.io";
import { trustedOrigins } from "@outlett/auth/origins";
import { onBillingChange } from "../modules/billing/changes";
import { incomingHeaders } from "./express-route";
import { ApiProblem } from "./errors";

type Authorize = (headers: Headers, input: Record<string, unknown>) => Promise<string>;
const outletRoom = (id: string) => `billing:${id}`;

export function attachSocketServer(server: HttpServer, authorize: Authorize) {
  const io = new Server(server, {
    serveClient: false,
    cors: { origin: [...trustedOrigins], credentials: true },
    allowRequest: ({ headers }, allow) => allow(null, trustedOrigins.has(headers.origin ?? "")),
    maxHttpBufferSize: 4096,
    connectTimeout: 10_000,
  });

  io.use(async (socket, next) => {
    try {
      const outletId = await authorize(incomingHeaders(socket.request), socket.handshake.auth);
      socket.data.outletId = outletId;
      next();
    } catch (error) {
      if (error instanceof ApiProblem && error.status < 500) {
        next(Object.assign(new Error("Billing subscription denied."), { data: { status: error.status } }));
      } else {
        console.error("Billing socket authorization failed", error);
        next(new Error("Could not authorize the billing subscription."));
      }
    }
  });

  io.on("connection", (socket) => {
    void socket.join(outletRoom(socket.data.outletId));
    // Renew membership against the current session cookie on a fresh connection.
    const renew = setTimeout(() => socket.conn.close(), 4 * 60_000 + Math.random() * 60_000).unref();
    socket.once("disconnect", () => clearTimeout(renew));
  });

  const unsubscribe = onBillingChange((id, change) => {
    io.to(outletRoom(id)).emit("billing:changed", change);
  });
  server.once("close", unsubscribe);
  return io;
}
