import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { pathToFileURL } from "node:url";

const frontends = ["dashboard", "billing", "captain", "dinein"];
const workspaceFiles = new Set([
  ".node-version", ".nvmrc", ".npmrc", "package.json", "pnpm-lock.yaml",
  "pnpm-workspace.yaml", "tsconfig.base.json", "turbo.json", "eslint.frontend.mjs",
]);
const plannerFiles = new Set([
  ".github/workflows/cloudflare.yml", "deploy/cloudflare-plan.mjs", "deploy/cloudflare-plan.test.mjs",
  "deploy/validate-cloudflare.py", "deploy/test_cloudflare_config.py",
  "scripts/vite-build-env.mjs", "scripts/vite-build-env.test.mjs",
]);

function workspacePackages() {
  const packages = new Map();
  for (const parent of ["apps", "packages"]) {
    for (const entry of readdirSync(parent, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const directory = `${parent}/${entry.name}`;
      const file = `${directory}/package.json`;
      if (!existsSync(file)) continue;
      const manifest = JSON.parse(readFileSync(file, "utf8"));
      const dependencies = Object.entries({
        ...manifest.dependencies, ...manifest.devDependencies,
        ...manifest.peerDependencies, ...manifest.optionalDependencies,
      }).filter(([, version]) => version.startsWith("workspace:")).map(([name]) => name);
      packages.set(manifest.name, { directory, dependencies });
    }
  }
  return packages;
}

export function selectWorkers(paths, packages = workspacePackages()) {
  return selectApplications(paths, packages).filter((app) => frontends.includes(app));
}

export function selectApplications(paths, packages = workspacePackages()) {
  const changed = paths.filter((file) =>
    !/\.(md|mdx)$/i.test(file) && !/(^|\/)docs\//.test(file) &&
    !/(^|\/)node_modules\//.test(file) && !file.startsWith("packages/database/drizzle/"),
  );
  const sharedConfig = changed.some((file) => workspaceFiles.has(file) || file.startsWith("patches/"));
  const frontendCI = changed.some((file) => plannerFiles.has(file));
  const visited = new Map();

  function affected(name) {
    if (visited.has(name)) return visited.get(name);
    const pkg = packages.get(name);
    if (!pkg) return false;
    visited.set(name, false);
    const result = changed.some((file) => file.startsWith(`${pkg.directory}/`)) ||
      pkg.dependencies.some(affected);
    visited.set(name, result);
    return result;
  }

  const apps = frontends.filter((worker) => sharedConfig || frontendCI || affected(`@outlett/${worker}`));
  if (sharedConfig || affected("@outlett/api") || changed.some((file) =>
    file === ".dockerignore" || ["deploy/docker/database-url.mjs", "deploy/docker/with-database.sh",
      "deploy/docker/migrate.sh", "deploy/docker/api-package.json"].includes(file) ||
    file.startsWith("deploy/ci/") || file.startsWith(".github/workflows/"))) apps.push("api");
  if (paths.some((file) => file.startsWith("packages/database/drizzle/")) && !apps.includes("api")) apps.push("api");
  return apps;
}

function git(...args) {
  return execFileSync("git", args, { encoding: "utf8", maxBuffer: 32 * 1024 * 1024 });
}

export function changes(base, head, cumulative) {
  const paths = git("diff", "--name-only", "--no-renames", "-z", base, head).split("\0");
  if (cumulative) {
    // Include files that changed and were later reverted during a partially deployed release.
    const history = git("log", "--first-parent", "--diff-merges=first-parent", "--format=", "--name-only",
      "--no-renames", "-z", `${base}..${head}`);
    paths.push(...history.split("\0"));
  }
  return paths.filter(Boolean);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [base, head, mode] = process.argv.slice(2);
  if (!base || !head || !["push", "pull_request"].includes(mode)) {
    throw new Error("Usage: node deploy/cloudflare-plan.mjs BASE HEAD push|pull_request");
  }
  console.log(selectWorkers(changes(base, head, mode === "push")).join(" "));
}
