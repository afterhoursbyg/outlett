import assert from "node:assert/strict";
import test from "node:test";
import { frontendEnvDir } from "./vite-build-env.mjs";

test("only dev servers load the workspace environment files", () => {
  const local = { NODE_ENV: "development", VITE_API_URL: "http://localhost:4000" };
  assert.equal(frontendEnvDir("serve", "/workspace", local), "/workspace");
  assert.equal(frontendEnvDir("build", "/workspace", {}), false);
  assert.equal(frontendEnvDir("build", "/workspace", {
    NODE_ENV: "production", VITE_API_URL: "https://api.outlett.in",
    VITE_BILLING_URL: "https://billing.outlett.in", VITE_CAPTAIN_URL: "https://captain.outlett.in",
  }), false);
  assert.throws(() => frontendEnvDir("build", "/workspace", local), /NODE_ENV=production/);
});

test("production builds reject local or non-origin URL overrides", () => {
  for (const value of ["http://localhost:4000", "https://localhost:4000", "https://127.0.0.1", "https://[::1]", "https://api.outlett.in/path"]) {
    assert.throws(() => frontendEnvDir("build", "/workspace", { VITE_API_URL: value }), /public HTTPS origin/);
  }
  assert.throws(() => frontendEnvDir("build", "/workspace", { VITE_CAPTAIN_URL: "http://localhost:3003" }), /VITE_CAPTAIN_URL/);
});
