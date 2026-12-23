import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { selectWorkers } from "./cloudflare-plan.mjs";

test("selects frontends using the workspace dependency graph", () => {
  assert.deepEqual(selectWorkers(["apps/dashboard/src/main.tsx"]), ["dashboard"]);
  assert.deepEqual(selectWorkers(["apps/dinein/src/guest-menu.tsx", "apps/dinein/wrangler.toml"]), ["dinein"]);
  assert.deepEqual(selectWorkers(["packages/ui/src/offline-banner.tsx"]), ["dashboard", "billing", "captain", "dinein"]);
  assert.deepEqual(selectWorkers(["packages/order-ui/src/index.tsx"]), ["billing", "captain"]);
  assert.deepEqual(selectWorkers(["packages/api-client/src/index.ts"]), ["dashboard", "billing", "captain", "dinein"]);
  assert.deepEqual(selectWorkers(["pnpm-lock.yaml"]), ["dashboard", "billing", "captain", "dinein"]);
  assert.deepEqual(selectWorkers(["tsconfig.base.json"]), ["dashboard", "billing", "captain", "dinein"]);
  assert.deepEqual(selectWorkers(["deploy/validate-cloudflare.py"]), ["dashboard", "billing", "captain", "dinein"]);
  assert.deepEqual(selectWorkers(["deploy/test_cloudflare_config.py"]), ["dashboard", "billing", "captain", "dinein"]);
  assert.deepEqual(selectWorkers(["scripts/vite-build-env.mjs"]), ["dashboard", "billing", "captain", "dinein"]);
  assert.deepEqual(selectWorkers(["scripts/vite-build-env.test.mjs"]), ["dashboard", "billing", "captain", "dinein"]);
});

test("skips backend and documentation changes", () => {
  assert.deepEqual(selectWorkers([
    "apps/api/src/proxy.ts", "README.md", "apps/billing/README.md",
    "packages/database/drizzle/0001_example.sql", "apps/captain/node_modules/example.js",
  ]), []);
});

test("production recovery sees a frontend change followed by a revert", (t) => {
  const cwd = mkdtempSync(join(tmpdir(), "outlett-plan-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const git = (...args) => execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
  git("init", "--quiet");
  git("config", "user.email", "ci@example.test");
  git("config", "user.name", "CI");
  for (const worker of ["dashboard", "billing", "captain", "dinein"]) {
    mkdirSync(join(cwd, "apps", worker), { recursive: true });
    writeFileSync(join(cwd, "apps", worker, "package.json"), JSON.stringify({ name: `@outlett/${worker}` }));
  }
  mkdirSync(join(cwd, "packages"));
  const file = join(cwd, "apps", "billing", "index.html");
  writeFileSync(file, "active");
  git("add", ".");
  git("commit", "--quiet", "-m", "initial");
  const base = git("rev-parse", "HEAD");
  writeFileSync(file, "attempted");
  git("commit", "--quiet", "-am", "attempted deploy");
  writeFileSync(file, "active");
  git("commit", "--quiet", "-am", "revert");

  const script = fileURLToPath(new URL("./cloudflare-plan.mjs", import.meta.url));
  const plan = (mode) => execFileSync(process.execPath, [script, base, "HEAD", mode], { cwd, encoding: "utf8" }).trim();
  assert.equal(plan("push"), "billing");
  assert.equal(plan("pull_request"), "");
});

test("selects the API for migrations and image inputs without widening Worker deployments", async () => {
  const { selectApplications } = await import("./cloudflare-plan.mjs");
  assert.deepEqual(selectApplications(["packages/database/drizzle/example/migration.sql"]), ["api"]);
  assert.deepEqual(selectApplications(["apps/api/Dockerfile"]), ["api"]);
  assert.deepEqual(selectApplications(["apps/dinein/src/main.tsx"]), ["dinein"]);
});
