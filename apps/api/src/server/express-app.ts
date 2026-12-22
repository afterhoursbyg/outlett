import express, { type ErrorRequestHandler } from "express";
import { pool } from "@outlett/database";
import { registerRoutes } from "../modules";
import { apiOriginPolicy } from "./api-origin";
import { incomingHeaders, serveRoute } from "./express-route";

export function createApiServer() {
  const app = express();
  const pending = new Set<Promise<void>>();
  app.disable("x-powered-by");
  app.enable("case sensitive routing");

  const defer = (task: () => Promise<void>) => {
    const job = Promise.resolve().then(task).catch((error) => {
      console.error("Background API task failed", error);
    });
    pending.add(job);
    void job.then(() => pending.delete(job));
  };

  app.use((_request, response, next) => {
    response.set({
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      "Referrer-Policy": "no-referrer",
    });
    next();
  });
  app.get("/healthz", (_request, response) => {
    response.json({ status: "ok" });
  });
  app.get(["/health", "/readyz"], async (_request, response) => {
    try {
      const check = { text: "select 1", query_timeout: 2_000 };
      await pool.query(check);
      response.json({ status: "ready" });
    } catch {
      response.status(503).json({ status: "unavailable" });
    }
  });

  app.use("/api", (request, response, next) => {
    const { headers, status } = apiOriginPolicy(request.method, incomingHeaders(request), request.path.startsWith("/dine-in/"));
    for (const [name, value] of headers) {
      if (name === "vary") response.vary(value);
      else response.setHeader(name, value);
    }
    if (status === 403) {
      response.status(status).json({ message: "This request origin is not allowed." });
    } else if (status === 204) {
      response.status(status).end();
    } else {
      next();
    }
  });

  registerRoutes((path, handlers) => {
    const { GET, POST } = handlers;
    if (GET) app.get(path, (request, response) => serveRoute(request, response, GET, defer));
    if (POST) app.post(path, (request, response) => serveRoute(request, response, POST, defer));
  });

  app.use((_request, response) => {
    response.status(404).json({ message: "Page not found." });
  });
  const handleError: ErrorRequestHandler = (error: unknown, _request, response, next) => {
    if (response.headersSent) return next(error);
    if (error instanceof URIError) {
      response.status(400).json({ message: "Invalid request path." });
      return;
    }
    console.error("API request failed", error);
    response.status(500).json({ message: "The request failed. Try again." });
  };
  app.use(handleError);

  return { app, drainBackgroundTasks: () => Promise.allSettled(pending) };
}
