import { createServer } from "node:http";
import { resolve } from "node:path";
import { config } from "dotenv";

config({
  path: [resolve("../../.env.local"), resolve("../../.env")],
  quiet: true,
});

async function start() {
  const host = process.env.HOST || "127.0.0.1";
  const defaultPort = process.env.NODE_ENV === "production" ? 3000 : 4000;
  const port = Number(process.env.PORT ?? defaultPort);
  if (!Number.isInteger(port) || port < 1 || port > 65_535) throw new Error("PORT must be between 1 and 65535.");

  const [{ createApiServer }, { pool }, { attachSocketServer }, { authorizeBillingSocket }] = await Promise.all([
    import("./server/express-app"),
    import("@outlett/database"),
    import("./server/socket-server"),
    import("./modules/billing/socket-access"),
  ]);
  const { app, drainBackgroundTasks } = createApiServer();
  const server = createServer(app);
  const sockets = attachSocketServer(server, authorizeBillingSocket);
  server.listen(port, host, () => console.log(`Outlett API listening on ${host}:${port}`));
  server.on("error", (error) => {
    console.error("Could not start the API server", error);
    process.exitCode = 1;
    void pool.end();
  });

  let shuttingDown = false;
  function shutdown() {
    if (shuttingDown) return;
    shuttingDown = true;
    // Disconnect clients and let in-flight HTTP requests finish.
    const closeConnections = setTimeout(() => server.closeAllConnections(), 10_000).unref();
    const deadline = setTimeout(() => process.exit(1), 15_000).unref();
    void sockets.close(async (error) => {
      clearTimeout(closeConnections);
      try {
        if (error) throw error;
        await drainBackgroundTasks();
        await pool.end();
      } catch (shutdownError) {
        console.error("API shutdown failed", shutdownError);
        process.exitCode = 1;
      } finally {
        clearTimeout(deadline);
      }
    });
  }

  process.once("SIGTERM", shutdown);
  process.once("SIGINT", shutdown);
}

void start().catch((error: unknown) => {
  console.error("Could not start the API", error);
  process.exitCode = 1;
});
