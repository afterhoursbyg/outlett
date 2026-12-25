import { createHash } from "node:crypto";
import { and, eq, gt } from "drizzle-orm";
import type { BillingRole } from "@outlett/auth/billing-permissions";
import { db } from "@outlett/database";
import { verifications } from "@outlett/database/schema";

type PinAssignment = { outletId: string; pinHash: string | null };

function identifier(sessionId: string, outletId: string, role: BillingRole) {
  return `billing-app-pin:${sessionId}:${outletId}:${role}`;
}

function fingerprint(pinHash: string) {
  return createHash("sha256").update(pinHash).digest("hex");
}

export function appPinDestination(outletCode: string) {
  return `/sign-in?appPin=${encodeURIComponent(outletCode)}`;
}

export async function hasVerifiedAppPin(sessionId: string, role: BillingRole, assignment: PinAssignment) {
  if (!assignment.pinHash) return true;
  const [proof] = await db.select({ id: verifications.id }).from(verifications).where(and(
    eq(verifications.identifier, identifier(sessionId, assignment.outletId, role)),
    eq(verifications.value, fingerprint(assignment.pinHash)),
    gt(verifications.expiresAt, new Date()),
  )).limit(1);
  return Boolean(proof);
}

export async function recordVerifiedAppPin(
  session: { id: string; expiresAt: Date },
  role: BillingRole,
  assignment: PinAssignment,
  pinHash: string,
) {
  // A changed PIN produces a different fingerprint, invalidating all proofs for the old PIN.
  await db.insert(verifications).values({
    identifier: identifier(session.id, assignment.outletId, role),
    value: fingerprint(pinHash),
    expiresAt: session.expiresAt,
  });
}
