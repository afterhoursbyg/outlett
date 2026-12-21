import assert from "node:assert/strict";
import test from "node:test";
import { allowedAuthPath } from "../modules/auth/route-policy";
import { limitRequestBody } from "./request-body";

test("the public auth surface allows app flows and denies account provisioning and admin operations", () => {
  assert.equal(allowedAuthPath("/api/auth/sign-in/username", "POST"), "/sign-in/username");
  assert.equal(allowedAuthPath("/api/auth/two-factor/verify-backup-code", "POST"), "/two-factor/verify-backup-code");
  assert.equal(allowedAuthPath("/api/auth/get-session", "GET"), "/get-session");
  for (const path of ["/sign-up/email", "/admin/create-user", "/update-user", "/reset-password"]) {
    assert.equal(allowedAuthPath("/api/auth" + path, "POST"), null);
  }
  assert.equal(allowedAuthPath("/api/auth/sign-in/username", "GET"), null);
});

test("request bodies enforce the byte limit independently of content-length", async () => {
  const url = "https://api.outlett.in/api/auth/sign-in/email";
  const body = () => new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new TextEncoder().encode("abc"));
      controller.enqueue(new TextEncoder().encode("def"));
      controller.close();
    },
  });
  for (const headers of [undefined, { "content-length": "1" }]) {
    const request = new Request(url, { method: "POST", body: body(), duplex: "half", headers } as RequestInit);
    assert.equal(await limitRequestBody(request, 5), null);
  }
  const request = new Request(url, { method: "POST", body: "abcdef", headers: { "content-type": "text/plain" } });
  const bounded = await limitRequestBody(request, 6);
  assert.equal(await bounded?.text(), "abcdef");
  assert.equal(bounded?.headers.get("content-type"), "text/plain");
});

test("multipart request reconstruction preserves form fields", async () => {
  const form = new FormData();
  form.append("arguments", '["outlet"]');
  form.append("field:invoice", new File(["document"], "invoice.pdf"));
  const request = new Request("https://api.outlett.in/api/dashboard/inventory/upload", { method: "POST", body: form });
  const bounded = await limitRequestBody(request, 1024);
  const parsed = await bounded?.formData();
  assert.equal(parsed?.get("arguments"), '["outlet"]');
  assert.equal(await (parsed?.get("field:invoice") as File).text(), "document");
});

test("self-hosted rate limiting accepts a single IP from the explicitly trusted proxy", async () => {
  const { clientIp } = await import("./client-ip");
  const headers = new Headers({ "x-outlett-client-ip": "192.0.2.1", "x-vercel-forwarded-for": "198.51.100.2" });
  assert.equal(clientIp(headers, {}), undefined);
  assert.equal(clientIp(headers, { OUTLETT_TRUST_PROXY: "1" }), "192.0.2.1");
  headers.delete("x-outlett-client-ip");
  assert.equal(clientIp(headers, { OUTLETT_TRUST_PROXY: "1" }), undefined);
  headers.set("x-outlett-client-ip", "192.0.2.1, 192.0.2.2");
  assert.equal(clientIp(headers, { OUTLETT_TRUST_PROXY: "1" }), undefined);
});
