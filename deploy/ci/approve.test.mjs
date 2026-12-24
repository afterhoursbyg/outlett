import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { runApproval } from "./approve.mjs";

const sha = "a".repeat(40);
const digest = `sha256:${"b".repeat(64)}`;
const oldSha = "c".repeat(40);
const oldDigest = `sha256:${"d".repeat(64)}`;
const journal = "e".repeat(64);
const url = "https://github.com/afterhoursbyg/outlett/actions/runs/";
const workers = Object.fromEntries(["dashboard", "billing", "captain", "dinein"].map((name) =>
  [name, { sha, version: "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee" }]));
const sql = "ALTER TABLE items ADD COLUMN sample text;\n";

function fixture(overrides = {}) {
  const calls = [];
  const progress = {};
  const messages = [];
  let refReads = 0;
  let runReads = 0;
  const trustedRun = {
    head_sha: sha,
    head_branch: "main",
    head_repository: { full_name: "afterhoursbyg/outlett" },
  };
  const first = { name: "20261224000000_add_sample", sha256: createHash("sha256").update(sql).digest("hex"), sql };
  const options = {
    github: {
      async get(route) {
        if (route === "git/ref/heads/main") {
          refReads++;
          return { object: { type: "commit", sha: refReads === overrides.staleOn ? oldSha : sha } };
        }
        if (route === "actions/runs/10") return {
          ...trustedRun, id: 10, path: ".github/workflows/ci.yml", event: "push",
          status: "completed", conclusion: overrides.validation ?? "success",
        };
        if (route === "actions/runs/20") return {
          ...trustedRun, id: 20, path: ".github/workflows/release-production.yml", event: "workflow_dispatch",
          head_sha: overrides.releaseSha ?? sha,
          run_attempt: overrides.attempt ?? 1, status: ++runReads === 1 ? "in_progress" : "completed",
          conclusion: overrides.conclusion ?? "success",
        };
        assert.match(route, /^contents\//);
        return { encoding: "base64", content: Buffer.from(overrides.definition ??
          "      approved_sha:\n      approved_digest:\n      approval_nonce:\n").toString("base64") };
      },
      async pages() {
        return [{ context: "outlett/candidate-digest", creator: { login: overrides.actor ?? "github-actions[bot]" },
          state: "success", description: digest, target_url: `${url}10` }];
      },
      async dispatch(inputs) {
        calls.push(["dispatch", inputs]);
        if (overrides.dispatchError) throw new Error("Dispatch response lost.");
        return { workflow_run_id: overrides.runId ?? 20, html_url: `${url}20` };
      },
      async evidence() {
        const evidence = Object.fromEntries(Object.entries(workers).map(([name, worker]) =>
          [name, { ...worker, affected: name === "dashboard" }]));
        return { sha, digest, run: "20-1", workers: evidence, ...overrides.evidence };
      },
    },
    async remote(request) {
      calls.push([request]);
      if (request.startsWith("review ")) {
        if (overrides.journalError) throw new Error("Migration journal does not match the candidate inventory.");
        return JSON.stringify({ sha, digest, liveSha: oldSha, liveDigest: oldDigest, journal, applied: 2, expected: 3,
          status: "pending", pending: [first], ...overrides.review });
      }
      if (request.startsWith("approve ")) {
        if (overrides.approvalError) throw new Error("Production changed since review.");
        return "approved\n";
      }
      return JSON.stringify({ sha, digest, run: "20-1", count: 3, approvalCleared: true,
        healthy: true, backup: { archive: "outlett-test.dump", checksum: journal, stamp: 1800000000 },
        workers, ...overrides.host });
    },
    async ask(prompt) { return prompt.startsWith("Deployment policy") ? (overrides.policy ?? "compatible") :
      (overrides.answer ?? `approve ${overrides.policy ?? "compatible"} ${sha}`); },
    print: (message) => messages.push(message),
    async pause() { if (overrides.interrupted) throw new Error("Session interrupted."); },
    progress,
  };
  return { run: () => runApproval(options), calls, messages, progress };
}

for (const policy of ["compatible", "maintenance"]) {
  test(`requires an explicit ${policy} confirmation and verifies the exact run`, async () => {
    const { run, calls, messages, progress } = fixture({ policy });
    await run();
    assert.equal(calls.length, 4);
    assert.equal(calls[0][0], `review ${sha} ${digest}`);
    const nonce = calls[1][0].split(" ").at(-1);
    assert.match(nonce, /^[0-9a-f]{32}$/);
    assert.equal(calls[1][0], `approve ${sha} ${digest} ${oldSha} ${oldDigest} ${journal} ${policy} ${nonce}`);
    assert.deepEqual(calls[2], ["dispatch", { approved_sha: sha, approved_digest: digest, approval_nonce: nonce }]);
    assert.equal(calls[3][0], `verify 20-1 ${sha} ${digest}`);
    assert.equal(progress.url, `${url}20`);
    assert.ok(messages.some((message) => message.includes(sql) && message.includes("possible locks")));
    assert.match(messages.at(-2), /Success.*3 migrations.*backup.*approval cleared/);
    assert.match(messages.at(-1), /dashboard/);
  });
}

const scenarios = [
  ["untrusted GitHub status", { actor: "someone" }, /no trusted API candidate/, 0],
  ["failed validation run", { validation: "failure" }, /did not complete successfully/, 0],
  ["old workflow protocol", { definition: "old workflow" }, /does not support pinned/, 0],
  ["modified or deleted applied migration", { journalError: true }, /does not match/, 1],
  ["image digest mismatch", { review: { digest: oldDigest } }, /consistent pending/, 1],
  ["inconsistent migration count", { review: { expected: 10 } }, /consistent pending/, 1],
  ["altered SQL bytes", { review: { pending: [{ name: "20261224000000_bad", sql, sha256: journal }] } }, /checksum/, 1],
  ["invalid approval policy", { policy: "yes" }, /No deployment policy/, 1],
  ["declined confirmation", { answer: "yes" }, /Confirmation did not match/, 1],
  ["main changes before approval", { staleOn: 2 }, /changed after review/, 1],
  ["journal changes on the host during review", { approvalError: true }, /Production changed/, 2],
  ["main changes before dispatch", { staleOn: 3 }, /changed after review/, 2],
  ["uncertain dispatch skips retries", { dispatchError: true }, /response lost/, 3],
  ["no run ID skips retries", { runId: 0 }, /exact deployment run ID/, 3],
  ["workflow picked a different revision", { releaseSha: oldSha }, /does not match/, 3],
  ["workflow rerun is refused", { attempt: 2 }, /does not match/, 3],
  ["interrupted monitoring skips retries", { interrupted: true }, /interrupted/, 3],
  ["failed deployment skips post-checks and retries", { conclusion: "failure" }, /workflow failed/, 3],
  ["wrong journal count fails verification", { host: { count: 2 } }, /could not be verified/, 4],
  ["missing backup receipt fails verification", { host: { backup: null } }, /could not be verified/, 4],
  ["failed health fails verification", { host: { healthy: false } }, /could not be verified/, 4],
  ["uncleared approval fails verification", { host: { approvalCleared: false } }, /could not be verified/, 4],
  ["wrong frontend release record fails verification", { host: { workers: { ...workers, dashboard: { ...workers.dashboard, sha: oldSha } } } }, /dashboard record/, 4],
  ["missing frontend evidence fails verification", { evidence: { workers: {} } }, /frontend evidence/, 4],
];

for (const [name, overrides, message, callCount] of scenarios) {
  test(name, async () => {
    const { run, calls, messages } = fixture(overrides);
    await assert.rejects(run(), message);
    assert.equal(calls.length, callCount);
    assert.equal(messages.some((line) => line.startsWith("Success.")), false);
  });
}
