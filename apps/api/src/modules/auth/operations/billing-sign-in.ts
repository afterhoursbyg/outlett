import { findActiveOutletByCode } from "../../outlets/services/outlet-code";
import { ADMIN_OUTLET_CODE, outletCodeSchema } from "@outlett/validators/accounts";
import { requestHeaders } from "../../../server/request-context";
import { verifySecret } from "@outlett/auth/pin";
import { limitPublicAttempts } from "../services/outlet-lookup-limit";
import { hasVerifiedAppPin, recordVerifiedAppPin } from "../../billing/services/app-pin";
import { getCurrentSession } from "../session";
import { BILLING_APP_ROLES, type BillingAppMode } from "@outlett/auth/billing-permissions";
import { findBillingAppAssignment } from "../../billing/repositories/app-assignments";

const genericOutletError = "We could not continue with those details.";

export async function checkOutletCode(rawCode: string) {
  const code = rawCode.trim();
  if (code === ADMIN_OUTLET_CODE || !outletCodeSchema.safeParse(code).success) return { ok: false as const, message: genericOutletError };

  const row = await findActiveOutletByCode(code);
  if (!row) return { ok: false as const, message: genericOutletError };
  return { ok: true as const, code: row.code, name: row.name };
}

export async function resolveSignedInDestination(rawCode: string, mode: BillingAppMode, pin?: string | null) {
  const session = await getCurrentSession();
  if (!session) return { ok: false as const, message: genericOutletError };
  const code = rawCode.trim();

  if (code === ADMIN_OUTLET_CODE || !outletCodeSchema.safeParse(code).success) return { ok: false as const, message: genericOutletError };

  const role = BILLING_APP_ROLES[mode];
  const assignment = await findBillingAppAssignment(session.user.id, role, { code });
  if (!assignment) {
    return { ok: false as const, message: `Ask an outlet owner to assign you to an active sub-outlet and grant ${mode === "captain" ? "Captain" : "Billing"} access in Dashboard → Billing.` };
  }
  if (assignment.pinHash && !(await hasVerifiedAppPin(session.session.id, role, assignment))) {
    if (!pin) return { ok: true as const, requiresPin: true as const };
    await limitPublicAttempts(requestHeaders(), "app-pin", 5, "Too many PIN attempts. Wait five minutes and try again.", session.user.id);
    if (!(await verifySecret({ hash: assignment.pinHash, password: pin }))) {
      return { ok: false as const, message: "That app PIN is incorrect." };
    }
    await recordVerifiedAppPin(session.session, role, assignment, assignment.pinHash);
  }
  return { ok: true as const, requiresPin: false as const, destination: `/outlet/${assignment.outletSlug}` };
}
