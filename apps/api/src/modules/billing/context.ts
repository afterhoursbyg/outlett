import { requestHeaders } from "../../server/request-context";
import { ApiProblem } from "../../server/errors";
import { clientIp } from "../../server/client-ip";

import { BILLING_APP_ROLES, isBillingAppMode, type BillingAppMode } from "@outlett/auth/billing-permissions";
import type { RequestContext } from "@outlett/auth/context";
import { requireSession } from "../auth/session";
import { appPinDestination, hasVerifiedAppPin } from "./services/app-pin";
import { findBillingAppAssignment } from "./repositories/app-assignments";

/** Standalone requests use only the grants and location assigned for that app. */
export async function requireBillingContext(outletSlug: string, mode?: BillingAppMode) {
  const session = await requireSession();
  const headers = requestHeaders();
  const origin = headers.get("origin");
  const originMode = origin === "https://captain.outlett.in" || origin === "http://localhost:3003" || origin === "http://127.0.0.1:3003" ? "captain"
    : origin === "https://billing.outlett.in" || origin === "http://localhost:3002" || origin === "http://127.0.0.1:3002" ? "pos"
    : undefined;
  if (mode && originMode && mode !== originMode) throw new ApiProblem(403, "This assignment belongs to a different app.", "/no-access");
  const role = BILLING_APP_ROLES[originMode ?? mode ?? "pos"];
  const assignment = await findBillingAppAssignment(session.user.id, role, { slug: outletSlug });
  if (!assignment) throw new ApiProblem(403, "Ask an outlet owner to grant access in Dashboard → Billing.", "/no-access");

  if (!(await hasVerifiedAppPin(session.session.id, role, assignment))) {
    throw new ApiProblem(403, "Enter the app PIN to continue.", appPinDestination(assignment.outletCode));
  }

  const { pinHash: _pinHash, subOutlet, billingPermissions, ...outlet } = assignment;
  const ctx: RequestContext = {
    userId: session.user.id,
    outletId: outlet.outletId,
    subOutletId: subOutlet.id,
    dineInEnabled: subOutlet.dineInEnabled,
    role,
    allowedOutletIds: [outlet.outletId],
    isPlatformAdmin: false,
    billingPermissions,
    ipAddress: clientIp(headers),
    userAgent: headers.get("user-agent") ?? undefined,
  };
  return { session, access: { ...outlet, role }, ctx, subOutlet, locations: [subOutlet], allowed: new Set(billingPermissions) };
}

export function billingModeFromRequest(request: Request) {
  const mode = new URL(request.url).searchParams.get("mode");
  if (!isBillingAppMode(mode)) throw new ApiProblem(400, "Choose a billing app.");
  return mode;
}
