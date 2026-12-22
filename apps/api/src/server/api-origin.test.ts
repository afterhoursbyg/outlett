import assert from "node:assert/strict";
import test from "node:test";

process.env.BETTER_AUTH_URL = "https://api.outlett.in";
process.env.BETTER_AUTH_TRUSTED_ORIGINS = "https://dashboard.outlett.in,https://billing.outlett.in,https://captain.outlett.in";
const policy = import("./api-origin");

test("allows credentialed requests only from exact trusted origins", async () => {
  const { apiOriginPolicy } = await policy;
  for (const app of ["dashboard", "billing", "captain"]) {
    const origin = `https://${app}.outlett.in`;
    const result = apiOriginPolicy("POST", new Headers({ origin, cookie: "session=present" }));
    assert.equal(result.status, null);
    assert.equal(result.headers.get("access-control-allow-origin"), origin);
    assert.equal(result.headers.get("access-control-allow-credentials"), "true");
    assert.equal(result.headers.get("cache-control"), "private, no-store");
    assert.equal(result.headers.get("vary"), "Origin");
  }
  for (const origin of ["null", "http://dashboard.outlett.in", "https://dashboard.outlett.in.example.com", "https://other.outlett.in"]) {
    for (const method of ["GET", "POST"]) {
      const result = apiOriginPolicy(method, new Headers({ origin }));
      assert.equal(result.status, 403);
      assert.equal(result.headers.has("access-control-allow-origin"), false);
    }
  }
});

test("requires a trusted origin for browser writes, including initial login", async () => {
  const { apiOriginPolicy } = await policy;
  assert.equal(apiOriginPolicy("POST", new Headers({ "sec-fetch-site": "same-site" })).status, 403);
  assert.equal(apiOriginPolicy("POST", new Headers({ cookie: "session=present" })).status, 403);
  assert.equal(apiOriginPolicy("POST", new Headers()).status, null);
  assert.equal(apiOriginPolicy("GET", new Headers()).status, null);
});

test("answers approved preflights and rejects unneeded headers or methods", async () => {
  const { apiOriginPolicy } = await policy;
  const origin = "https://billing.outlett.in";
  const headers = new Headers({ origin, "access-control-request-method": "POST", "access-control-request-headers": "content-type" });
  const result = apiOriginPolicy("OPTIONS", headers);
  assert.equal(result.status, 204);
  assert.equal(result.headers.get("access-control-allow-origin"), origin);
  assert.equal(result.headers.get("access-control-max-age"), "600");
  assert.equal(result.headers.get("access-control-allow-headers"), "Content-Type");
  headers.set("access-control-request-headers", "x-outlett-proxy-secret");
  assert.equal(apiOriginPolicy("OPTIONS", headers).status, 403);
  headers.delete("access-control-request-headers");
  headers.set("access-control-request-method", "DELETE");
  assert.equal(apiOriginPolicy("OPTIONS", headers).status, 403);
});

test("session and preference cookie namespaces differ by frontend origin", async () => {
  const { authUrl, cookieNamespace, requestAuthOrigin } = await import("@outlett/auth/origins");
  const appOrigins = ["dashboard", "billing", "captain"].map((app) => `https://${app}.outlett.in`);
  const names = appOrigins.map((origin) => cookieNamespace(requestAuthOrigin(new Headers({ origin }))));
  assert.equal(new Set(names).size, 3);
  for (const name of names) {
    assert.match(name, /^__Host-outlett-[a-f0-9]{24}$/);
    assert.notEqual(name, cookieNamespace(authUrl));
  }
  assert.equal(requestAuthOrigin(new Headers({ origin: "https://unknown.outlett.in" })), authUrl);
});

test("dine-in origin has uncredentialed CORS only on guest routes", async () => {
  const { apiOriginPolicy, isDineInOrigin } = await policy;
  const origin = "https://dinein.outlett.in";
  const headers = new Headers({ origin, "access-control-request-method": "POST", "access-control-request-headers": "content-type" });
  const guest = apiOriginPolicy("OPTIONS", headers, true);
  assert.equal(guest.status, 204);
  assert.equal(guest.headers.get("access-control-allow-origin"), origin);
  assert.equal(guest.headers.has("access-control-allow-credentials"), false);
  assert.equal(apiOriginPolicy("POST", headers).status, 403);
  assert.equal(apiOriginPolicy("POST", new Headers({ origin: `${origin}.example.com` }), true).status, 403);
  assert.equal(isDineInOrigin("https://captain.outlett.in"), false);
});
