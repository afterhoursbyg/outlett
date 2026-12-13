import assert from "node:assert/strict";
import { test } from "node:test";
import worker from "./frontend-worker.mjs";

const env = {
  UPSTREAM_API_ORIGIN: "https://api.outlett.in",
  OUTLETT_PROXY_SECRET: "test-secret",
  ASSETS: { fetch: async () => new Response("static asset") },
};

test("proxies the API without trusting client-supplied forwarding headers", async (t) => {
  t.mock.method(globalThis, "fetch", async (request, options) => {
    assert.equal(request.url, "https://api.outlett.in/api/auth/example?test=1");
    assert.equal(new Headers(options.headers).get("origin"), "https://billing.outlett.in");
    assert.equal(new Headers(options.headers).get("cookie"), "session=abc");
    assert.equal(new Headers(options.headers).get("x-forwarded-host"), "billing.outlett.in");
    assert.equal(new Headers(options.headers).get("x-outlett-frontend-origin"), "https://billing.outlett.in");
    assert.equal(new Headers(options.headers).get("x-outlett-proxy-secret"), "test-secret");
    assert.equal(options.redirect, "manual");
    assert.equal(options.cache, "no-store");
    assert.deepEqual(await request.json(), { example: true });
    return new Response(null, { status: 302, headers: [
      ["Location", "https://billing.outlett.in/sign-in"],
      ["Set-Cookie", "one=1; Secure; HttpOnly; Path=/"],
      ["Set-Cookie", "two=2; Secure; HttpOnly; Path=/"],
    ] });
  });
  const result = await worker.fetch(new Request("https://billing.outlett.in/api/auth/example?test=1", {
    method: "POST",
    body: JSON.stringify({ example: true }),
    headers: {
      origin: "https://billing.outlett.in",
      cookie: "session=abc",
      "x-forwarded-host": "incorrect.invalid",
      "x-outlett-proxy-secret": "incorrect",
    },
  }), env);
  assert.equal(result.status, 302);
  assert.equal(result.headers.get("Cache-Control"), "private, no-store");
  assert.equal(result.headers.getSetCookie().length, 2);
});

test("preserves asset responses and revalidates service workers", async () => {
  const page = await worker.fetch(new Request("https://billing.outlett.in/outlet/mfc"), env);
  assert.equal(await page.text(), "static asset");
  const script = await worker.fetch(new Request("https://billing.outlett.in/sw.js"), env);
  assert.equal(script.headers.get("Cache-Control"), "no-cache");
});

test("fails closed when the upstream or proxy secret is missing", async () => {
  const request = new Request("https://billing.outlett.in/api");
  const result = await worker.fetch(request, { ...env, OUTLETT_PROXY_SECRET: "" });
  assert.equal(result.status, 502);
  assert.equal(result.headers.get("Cache-Control"), "no-store");
});
