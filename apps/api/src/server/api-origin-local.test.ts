import assert from "node:assert/strict";
import test from "node:test";

process.env.BETTER_AUTH_URL = "http://localhost:4000";
process.env.ALLOWED_ORIGINS = "http://localhost:3001,http://localhost:3002,http://localhost:3003";
const policy = import("./api-origin");

test("local staff and guest ports use separate API origin policies", async () => {
  const { apiOriginPolicy, isDineInOrigin } = await policy;
  for (const port of [3001, 3002, 3003]) {
    const origin = `http://localhost:${port}`;
    const response = apiOriginPolicy("POST", new Headers({ origin, cookie: "session=present" }));
    assert.equal(response.status, null);
    assert.equal(response.headers.get("access-control-allow-credentials"), "true");
    assert.equal(isDineInOrigin(origin), false);
  }
  for (const host of ["localhost", "127.0.0.1"]) {
    const origin = `http://${host}:3004`;
    const headers = new Headers({
      origin,
      "access-control-request-method": "POST",
      "access-control-request-headers": "content-type",
    });
    const guest = apiOriginPolicy("OPTIONS", headers, true);
    assert.equal(guest.status, 204);
    assert.equal(guest.headers.get("access-control-allow-origin"), origin);
    assert.equal(guest.headers.has("access-control-allow-credentials"), false);
    assert.equal(apiOriginPolicy("OPTIONS", headers).status, 403);
  }
  assert.equal(isDineInOrigin("http://localhost:3000"), false);
});
