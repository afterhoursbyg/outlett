import assert from "node:assert/strict";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import test from "node:test";
import express from "express";
import { serveRoute } from "./express-route";
import { afterResponse, requestCookie, setResponseCookie } from "./request-context";

test("Express preserves route parameters, cookies and work scheduled after a response", async () => {
  const app = express();
  const tasks: Promise<void>[] = [];
  let published = false;
  app.post("/api/outlet/:slug", (request, response) =>
    serveRoute<{ slug: string }>(request, response, async (webRequest, { params }) => {
      setResponseCookie("selection", "location-id", { httpOnly: true, path: "/" });
      const result = Response.json({
        outlet: params.slug,
        preference: requestCookie("preference"),
        body: await webRequest.json(),
      });
      result.headers.append("Set-Cookie", "session=token; Path=/; HttpOnly");
      result.headers.append("Set-Cookie", "second=token; Path=/; HttpOnly");
      return result;
    }, (task) => { tasks.push(task()); }),
  );
  app.get("/api/events", (request, response) =>
    serveRoute(request, response, (webRequest) => {
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new TextEncoder().encode(": connected\n\n"));
          webRequest.signal.addEventListener("abort", () => controller.close(), { once: true });
        },
      });
      return new Response(body, { headers: { "content-type": "text/event-stream", "cache-control": "no-store, no-transform" } });
    }, (task) => { tasks.push(task()); }),
  );
  app.post("/api/publish", (request, response) =>
    serveRoute(request, response, () => {
      afterResponse(async () => { published = true; });
      return new Response(null, { status: 204 });
    }, (task) => { tasks.push(task()); }),
  );
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const stream = new AbortController();
  try {
    const result = await fetch(`${origin}/api/outlet/test%20outlet`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie: "preference=compact" },
      body: JSON.stringify({ order: 1 }),
    });
    assert.equal(result.status, 200);
    assert.deepEqual(await result.json(), { outlet: "test outlet", preference: "compact", body: { order: 1 } });
    assert.deepEqual(result.headers.getSetCookie().map((cookie) => cookie.split(";")[0]), [
      "selection=location-id", "session=token", "second=token",
    ]);
    const events = await fetch(`${origin}/api/events`, { signal: stream.signal });
    assert.equal(events.headers.get("cache-control"), "private, no-store, no-transform");
    const reader = events.body!.getReader();
    assert.match(new TextDecoder().decode((await reader.read()).value), /connected/);
    stream.abort();
    assert.equal((await fetch(`${origin}/api/publish`, { method: "POST" })).status, 204);
    await Promise.all(tasks);
    assert.equal(published, true);
  } finally {
    stream.abort();
    await new Promise<void>((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
      server.closeAllConnections();
    });
  }
});
