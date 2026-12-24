import { execFile } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { lstat, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline/promises";
import { setTimeout as delay } from "node:timers/promises";
import { pathToFileURL } from "node:url";

const repository = "afterhoursbyg/outlett";
const apiRoot = `repos/${repository}`;
const runUrl = `https://github.com/${repository}/actions/runs/`;
const workflow = "release-production.yml";
const workers = ["dashboard", "billing", "captain", "dinein"];
const shaPattern = /^[0-9a-f]{40}$/;
const hashPattern = /^[0-9a-f]{64}$/;
const digestPattern = /^sha256:[0-9a-f]{64}$/;
const versionPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const migrationPattern = /^[0-9]{14}_[A-Za-z0-9_]+$/;
const hash = (value) => createHash("sha256").update(value).digest("hex");

// Candidate-authored SQL must never write terminal control sequences.
const terminalText = (value) => value.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, (char) =>
  char === "\n" || char === "\t" ? char : `\\u{${char.codePointAt(0).toString(16)}}`);

function requireCheck(test, message) {
  if (!test) throw new Error(message);
}

function matchingRun(run, path, sha, events) {
  return run?.path === `.github/workflows/${path}` && run.head_branch === "main" &&
    run.head_sha === sha && run.head_repository?.full_name === repository &&
    events.includes(run.event);
}

async function candidateAtMain(github, expectedSha) {
  const ref = await github.get("git/ref/heads/main");
  const sha = ref?.object?.sha;
  requireCheck(ref?.object?.type === "commit" && shaPattern.test(sha), "GitHub did not return a valid main revision.");
  requireCheck(!expectedSha || sha === expectedSha, "Main changed after review. The approval cannot be used for a different candidate.");
  const statuses = await github.pages(`commits/${sha}/statuses?per_page=100`);
  const evidence = statuses.find((status) =>
    status.context === "outlett/candidate-digest" && status.creator?.login === "github-actions[bot]");
  const digest = evidence?.description;
  const id = evidence?.target_url?.startsWith(runUrl) ? evidence.target_url.slice(runUrl.length) : "";
  requireCheck(evidence?.state === "success" && digestPattern.test(digest) && /^\d+$/.test(id),
    "Current main has no trusted API candidate. Run Outlett validation and candidates on main.");
  const run = await github.get(`actions/runs/${id}`);
  requireCheck(String(run?.id) === id && matchingRun(run, "ci.yml", sha, ["push", "workflow_dispatch"]) &&
    run.status === "completed" && run.conclusion === "success", "The candidate's validation run did not complete successfully.");
  return { sha, digest, id };
}

async function assertFresh(github, candidate) {
  const current = await candidateAtMain(github, candidate.sha);
  requireCheck(current.sha === candidate.sha && current.digest === candidate.digest && current.id === candidate.id,
    "Main or its validation evidence changed after review. The approval cannot be used for a different candidate.");
}

function reviewJournal(report, candidate, print) {
  requireCheck(report?.sha === candidate.sha && report.digest === candidate.digest &&
    shaPattern.test(report.liveSha) && digestPattern.test(report.liveDigest) &&
    report.liveSha !== candidate.sha && report.liveDigest !== candidate.digest &&
    report.status === "pending" && hashPattern.test(report.journal) &&
    Number.isSafeInteger(report.applied) && report.applied > 0 &&
    Number.isSafeInteger(report.expected) && Array.isArray(report.pending) &&
    report.pending.length > 0 && report.expected - report.applied === report.pending.length,
  "Production did not return a consistent pending migration review.");
  let previous = "";
  for (const migration of report.pending) {
    requireCheck(migrationPattern.test(migration?.name) && migration.name > previous &&
      typeof migration.sql === "string" && hash(migration.sql) === migration.sha256, "Invalid migration order or SQL checksum.");
    previous = migration.name;
  }

  print(`Validated candidate ${candidate.sha}\nImage ${candidate.digest}\nValidation ${runUrl}${candidate.id}`);
  print(`Production API ${report.liveSha}\nProduction image ${report.liveDigest}`);
  print(`Migration journal ${report.applied} applied, ${report.pending.length} pending, ${report.expected} expected after release.`);
  for (const migration of report.pending) {
    const risks = [];
    if (/\b(?:DROP|TRUNCATE|DELETE)\b/i.test(migration.sql)) risks.push("possible data or schema removal");
    if (/\b(?:ALTER\s+TABLE|CREATE\s+(?:UNIQUE\s+)?INDEX|LOCK\s+TABLE)\b/i.test(migration.sql)) {
      risks.push("possible locks, scans, or table rewrites");
    }
    if (/\b(?:INSERT|UPDATE|DO|CALL|EXECUTE)\b/i.test(migration.sql)) risks.push("possible data changes or dynamic SQL");
    print(`\n${migration.name}  ${migration.sha256}\nReview: ${risks.join("; ") || "inspect SQL and dependencies"}\n${terminalText(migration.sql)}`);
  }
  print("\nRisk hints are heuristic. Review lock duration, backfills, compatibility with the serving API, and the recovery plan.");
  print("compatible keeps the old API serving during migration. maintenance stops the API before the backup.");
}

async function waitForRun(github, candidate, id, pause, print) {
  const deadline = Date.now() + 3 * 60 * 60 * 1000;
  let lastStatus;
  do {
    const run = await github.get(`actions/runs/${id}`);
    requireCheck(String(run?.id) === id && matchingRun(run, workflow, candidate.sha, ["workflow_dispatch"]) &&
      run.run_attempt === 1, "The deployment run does not match the reviewed commit or first dispatch attempt.");
    requireCheck(["queued", "requested", "waiting", "pending", "in_progress", "completed"].includes(run.status),
      "GitHub returned an unknown deployment state.");
    if (run.status !== lastStatus) print(`Deployment ${run.status}.`);
    lastStatus = run.status;
    if (run.status === "completed") {
      requireCheck(run.conclusion === "success", "The production workflow failed or was interrupted. Inspect the run and host state.");
      return;
    }
    await pause();
  } while (Date.now() < deadline);
  throw new Error("Timed out waiting for the deployment. Inspect the original run before taking further action.");
}

function verifyRelease(host, evidence, report, candidate, run) {
  requireCheck(host?.sha === candidate.sha && host.digest === candidate.digest && host.run === run &&
    host.count === report.expected && host.healthy === true && host.approvalCleared === true &&
    /^outlett-[a-zA-Z0-9-]+\.dump$/.test(host.backup?.archive) && hashPattern.test(host.backup?.checksum) &&
    Number.isSafeInteger(host.backup?.stamp) && host.backup.stamp > 0,
  "Production API, journal count, backup receipt, container health, or approval cleanup could not be verified.");
  requireCheck(evidence?.sha === candidate.sha && evidence.digest === candidate.digest && evidence.run === run &&
    Object.keys(evidence.workers ?? {}).length === workers.length, "The workflow's frontend evidence does not match this release.");
  const affected = [];
  for (const worker of workers) {
    const expected = evidence.workers[worker];
    const actual = host.workers?.[worker];
    requireCheck(typeof expected?.affected === "boolean" && shaPattern.test(expected.sha) &&
      versionPattern.test(expected.version) && (!expected.affected || expected.sha === candidate.sha) &&
      actual?.sha === expected.sha && actual.version === expected.version,
    `Production ${worker} record does not match the workflow's verified version.`);
    if (expected.affected) affected.push(worker);
  }
  return affected;
}

export async function runApproval({ github, remote, ask, print, pause, progress }) {
  const candidate = await candidateAtMain(github);
  const definition = await github.get(`contents/.github/workflows/${workflow}?ref=${candidate.sha}`);
  requireCheck(definition?.encoding === "base64" && typeof definition.content === "string" &&
    ["approved_sha", "approved_digest", "approval_nonce"].every((name) =>
      Buffer.from(definition.content, "base64").toString().includes(`      ${name}:`)),
  "Current main does not support pinned migration releases. Install the reviewed release tooling first.");
  const report = parseJson(await remote(`review ${candidate.sha} ${candidate.digest}`), "Production review");
  reviewJournal(report, candidate, print);
  const policy = (await ask("Deployment policy (compatible or maintenance): ")).trim();
  requireCheck(policy === "compatible" || policy === "maintenance", "No deployment policy was approved.");
  const confirmation = `approve ${policy} ${candidate.sha}`;
  requireCheck((await ask(`Type "${confirmation}" to approve this digest: `)) === confirmation,
    "Confirmation did not match. No approval was recorded.");

  await assertFresh(github, candidate);
  const nonce = randomBytes(16).toString("hex");
  progress.approvalAttempted = true;
  requireCheck((await remote(`approve ${candidate.sha} ${candidate.digest} ${report.liveSha} ${report.liveDigest} ${report.journal} ${policy} ${nonce}`)).trim() === "approved",
    "The host did not acknowledge the approval.");
  await assertFresh(github, candidate);
  const dispatched = await github.dispatch({
    approved_sha: candidate.sha,
    approved_digest: candidate.digest,
    approval_nonce: nonce,
  });
  const id = dispatched?.workflow_run_id;
  requireCheck(Number.isSafeInteger(id) && id > 0 && dispatched.html_url === `${runUrl}${id}`,
    "GitHub did not return an exact deployment run ID. Check Actions before any further dispatch.");
  progress.url = `${runUrl}${id}`;
  print(`Deployment run ${progress.url}`);
  await waitForRun(github, candidate, String(id), pause, print);

  const releaseRun = `${id}-1`;
  const evidence = await github.evidence(id);
  const host = parseJson(await remote(`verify ${releaseRun} ${candidate.sha} ${candidate.digest}`), "Production verification");
  const affected = verifyRelease(host, evidence, report, candidate, releaseRun);
  print(`Success. API ${candidate.sha}, ${host.count} migrations applied, backup ${host.backup.archive}, healthy containers, approval cleared.`);
  print(`Affected Workers verified: ${affected.join(", ") || "none"}.`);
}

function parseJson(content, description) {
  try {
    return JSON.parse(content);
  } catch {
    throw new Error(`${description} returned invalid JSON.`);
  }
}

const safeHostErrors = new Set([
  "An approval already exists for this revision. Reconcile it before proceeding.",
  "Candidate is already active.",
  "Candidate tag does not resolve to the reviewed digest.",
  "Migration journal does not match the candidate inventory.",
  "Production changed since review.",
  "Production has an unresolved deployment or rollback hold.",
  "Production needs a current restore verification.",
  "Runtime role or grants differ from the deployment contract.",
  "The active API image does not match the production migration journal.",
  "The approval CLI requires named journal rows. Reconcile the legacy journal first.",
  "The database journal changed since review.",
  "The running API image differs from the active release record.",
  "There are no new SQL migrations to approve. Use the normal release or reconcile the journal.",
  "Unexpected migration inventory length.",
]);

function command(file, args, { signal, input, timeout = 60_000, description }) {
  return new Promise((resolve, reject) => {
    const child = execFile(file, args, {
      signal, timeout, maxBuffer: 32 * 1024 * 1024,
      env: { ...process.env, GH_DEBUG: "", GH_PROMPT_DISABLED: "1", GH_NO_UPDATE_NOTIFIER: "1" },
    }, (error, output, stderr) => {
      if (!error) {
        resolve(output);
        return;
      }
      const diagnostic = file === "ssh" ? stderr.split(/\r?\n/).find((line) => safeHostErrors.has(line)) : undefined;
      reject(new Error(diagnostic ?? `${description} failed. Check the configured credentials, connectivity, and release state.`));
    });
    child.stdin.on("error", () => {});
    child.stdin.end(input);
  });
}

function clients(signal) {
  const api = async (route, options = {}) => parseJson(await command("gh", [
    "api", "--hostname", "github.com", "-H", "X-GitHub-Api-Version: 2026-03-10",
    ...(options.args ?? []), `${apiRoot}/${route}`,
  ], { signal, input: options.input, description: "GitHub API request" }), "GitHub");

  return {
    github: {
      get: api,
      async pages(route) { return (await api(route, { args: ["--paginate", "--slurp"] })).flat(); },
      dispatch(inputs) {
        return api(`actions/workflows/${workflow}/dispatches`, {
          args: ["--method", "POST", "--input", "-"],
          input: JSON.stringify({ ref: "main", inputs }),
        });
      },
      async evidence(id) {
        const dir = await mkdtemp(join(tmpdir(), "outlett-release-"));
        try {
          await command("gh", ["run", "download", String(id), "--repo", `github.com/${repository}`,
            "--name", "migration-release-evidence", "--dir", dir],
          { signal, description: "Deployment evidence download" });
          const file = join(dir, "outlett-release-evidence.json");
          const stat = await lstat(file);
          requireCheck(stat.isFile() && stat.size <= 64 * 1024, "Invalid deployment evidence file.");
          return parseJson(await readFile(file, "utf8"), "Deployment evidence");
        } finally {
          await rm(dir, { recursive: true, force: true });
        }
      },
    },
    remote: (request) => command("ssh", [
      "-T", "-o", "BatchMode=yes", "-o", "StrictHostKeyChecking=yes",
      "-o", "ClearAllForwardings=yes", "-o", "IdentitiesOnly=yes", "-o", "ForwardAgent=no", "-o", "ConnectTimeout=10",
      "-o", "ServerAliveInterval=10", "-o", "ServerAliveCountMax=2",
      "-l", "outlett-approve", "outlett", request,
    ], { signal, timeout: 360_000, description: `Restricted VPS ${request.split(" ")[0]}` }),
  };
}

async function main() {
  const progress = {};
  const abort = new AbortController();
  const stop = () => abort.abort();
  let terminal;
  try {
    requireCheck(process.argv.length === 2 && process.stdin.isTTY && process.stdout.isTTY,
      "Run pnpm deploy:approve in an interactive terminal. Approval requires explicit confirmation.");
    terminal = createInterface({ input: process.stdin, output: process.stdout });
    terminal.on("SIGINT", stop);
    terminal.on("close", stop);
    process.on("SIGINT", stop);
    process.on("SIGTERM", stop);
    await runApproval({
      ...clients(abort.signal),
      ask: (prompt) => terminal.question(prompt, { signal: abort.signal }),
      print: console.log,
      pause: () => delay(15_000, undefined, { signal: abort.signal }),
      progress,
    });
  } catch (error) {
    console.error(`Release not verified. ${abort.signal.aborted ? "Session interrupted." : terminalText(error.message)}`);
    if (progress.url) console.error(`Inspect ${progress.url} and the VPS release records. The CLI did not cancel or retry the run.`);
    else if (progress.approvalAttempted) {
      console.error("Approval or dispatch may have reached production. Inspect Actions and the host approval records before running again.");
    }
    process.exitCode = abort.signal.aborted ? 130 : 1;
  } finally {
    terminal?.close();
    process.off("SIGINT", stop);
    process.off("SIGTERM", stop);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
