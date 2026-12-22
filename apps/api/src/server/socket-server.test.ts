import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import test from "node:test";
import { io, type Socket } from "socket.io-client";
import { authUrl } from "@outlett/auth/origins";
import { notifyBillingChange } from "../modules/billing/changes";
import { ApiProblem } from "./errors";
import { runRequest } from "./request-context";
import { attachSocketServer } from "./socket-server";

function nextEvent(socket: Socket, event: string) {
  return new Promise<unknown>((resolve) => socket.once(event, resolve));
}

test("Socket.IO authenticates each connection and sends committed changes only to its outlet", { timeout: 5_000 }, async () => {
  const server = createServer();
  const sockets = attachSocketServer(server, async (headers, { outletSlug }) => {
    if (headers.get("cookie") !== `fixture=${outletSlug}` || typeof outletSlug !== "string") {
      throw new ApiProblem(401, "Please sign in.");
    }
    return outletSlug;
  });
  const clients: Socket[] = [];
  try {
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    function connect(outletSlug: string, cookie?: string, origin = authUrl, transport = "websocket") {
      const client = io(url, {
        auth: { outletSlug, mode: "pos" },
        extraHeaders: { origin, ...(cookie && { cookie }) },
        transports: [transport],
        autoConnect: false,
        reconnection: false,
      });
      clients.push(client);
      return client;
    }

    const anonymous = connect("first");
    const rejected = nextEvent(anonymous, "connect_error");
    anonymous.connect();
    const denial = await rejected as Error & { data: { status: number } };
    assert.equal(denial.data.status, 401);

    const untrusted = connect("first", "fixture=first", "https://untrusted.example");
    const blocked = nextEvent(untrusted, "connect_error");
    untrusted.connect();
    await blocked;

    const first = connect("first", "fixture=first");
    const second = connect("second", "fixture=second", authUrl, "polling");
    const connected = Promise.all([nextEvent(first, "connect"), nextEvent(second, "connect")]);
    first.connect();
    second.connect();
    await connected;
    assert.equal(first.io.engine.transport.name, "websocket");
    assert.equal(second.io.engine.transport.name, "polling");

    const receivedFirst: string[] = [];
    const receivedSecond: string[] = [];
    first.on("billing:changed", (change: string) => receivedFirst.push(change));
    second.on("billing:changed", (change: string) => receivedSecond.push(change));
    const firstDelivery = nextEvent(first, "billing:changed");
    const secondDelivery = nextEvent(second, "billing:changed");
    const after: (() => Promise<void>)[] = [];
    runRequest({ headers: new Headers(), after }, () => {
      notifyBillingChange("first", "orders");
      notifyBillingChange("second", "menu");
    });
    assert.equal(after.length, 2);
    assert.deepEqual(receivedFirst, []);
    assert.deepEqual(receivedSecond, []);
    for (const task of after) await task();
    await Promise.all([firstDelivery, secondDelivery]);
    assert.deepEqual(receivedFirst, ["orders"]);
    assert.deepEqual(receivedSecond, ["menu"]);

    const sessionDelivery = nextEvent(first, "billing:changed");
    after.length = 0;
    runRequest({ headers: new Headers(), after }, () => {
      notifyBillingChange("first", "session");
    });
    assert.deepEqual(receivedFirst, ["orders"]);
    for (const task of after) await task();
    assert.equal(await sessionDelivery, "session");
    assert.deepEqual(receivedFirst, ["orders", "session"]);
    assert.deepEqual(receivedSecond, ["menu"]);
  } finally {
    for (const client of clients) client.disconnect();
    await sockets.close();
  }
});
