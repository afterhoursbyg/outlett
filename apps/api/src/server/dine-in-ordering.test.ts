import assert from "node:assert/strict";
import { test } from "node:test";

import { isGuestOrderingUnlocked, resolveGuestOrdering } from "@outlett/types/menu";

test("guest ordering starts locked, including tables with a legacy PIN session", () => {
  assert.equal(isGuestOrderingUnlocked(null, 100), false);
  assert.equal(isGuestOrderingUnlocked({ expiresAt: 200 }, 100), false);
});

test("a manual unlock on an empty table expires", () => {
  assert.equal(isGuestOrderingUnlocked({ version: 2, expiresAt: 200 }, 100), true);
  assert.equal(isGuestOrderingUnlocked({ version: 2, expiresAt: 200 }, 200), false);
  assert.equal(isGuestOrderingUnlocked({ version: 2, expiresAt: 0 }, 100), false);
});

test("an open order unlocks guest ordering until staff locks the table or the order closes", () => {
  const session = resolveGuestOrdering(null, "first-order", 100);
  assert.ok(session);
  assert.equal(isGuestOrderingUnlocked(session, 100), true);
  assert.equal(resolveGuestOrdering(null, "first-order", 200)?.nonce, session.nonce);
  assert.notEqual(resolveGuestOrdering(null, "next-order", 200)?.nonce, session.nonce);
  assert.equal(resolveGuestOrdering(session, undefined, 200), null);

  const locked = { ...session, locked: true, expiresAt: 0 };
  assert.equal(isGuestOrderingUnlocked(resolveGuestOrdering(locked, "first-order", 200), 200), false);
  assert.equal(isGuestOrderingUnlocked(resolveGuestOrdering(locked, "next-order", 200), 200), true);
});

test("an open order retains the pending request and retry history from a manual session", () => {
  const pending = { id: "request", items: [] };
  const manual = { version: 2 as const, nonce: "manual", expiresAt: 100, pending, submittedIds: [pending.id] };
  const session = resolveGuestOrdering(manual, "open-order", 200);
  assert.deepEqual(session?.pending, pending);
  assert.deepEqual(session?.submittedIds, [pending.id]);
  assert.notEqual(session?.nonce, manual.nonce);
});
