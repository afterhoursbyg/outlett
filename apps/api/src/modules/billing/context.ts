import { requestHeaders } from "../../server/request-context";
import { ApiProblem } from "../../server/errors";

import { canUseBillingApp, isBillingAppMode, parseBillingPermissions, type BillingAppMode } from "@outlett/auth/billing-permissions";
import { requireOutletContext } from "../auth/session";

/**
 * The signed-in person's billing context for the outlet in the URL.
 * Standalone apps require a staff assignment with explicitly granted permissions.
 */
export async function requireBillingContext(outletSlug: string, mode?: BillingAppMode) {
  const base = await requireOutletContext(outletSlug);
  // Legacy Staff accounts can sign into either app. Scope their grants by the
  // Captain origin as well as by the mode supplied by the session endpoint.
  const origin = requestHeaders().get("origin");
  const captain = mode === "captain" || origin === "https://captain.outlett.in" ||
    origin === "http://localhost:3003" || origin === "http://127.0.0.1:3003";
  const billingPermissions = captain ? parseBillingPermissions(base.ctx.billingPermissions ?? []) : base.ctx.billingPermissions;
  if (!canUseBillingApp(base.access.role, billingPermissions, captain ? "captain" : mode)) {
    throw new ApiProblem(403, "Ask an outlet owner to grant access in Dashboard → Billing.", "/no-access");
  }
  const locations = base.subOutlets.filter((s) => !s.outletStock);
  const allowed = new Set(billingPermissions);
  return { session: base.session, access: base.access, ctx: { ...base.ctx, billingPermissions }, subOutlet: base.subOutlet, locations, allowed };
}

export function billingModeFromRequest(request: Request) {
  const mode = new URL(request.url).searchParams.get("mode");
  if (!isBillingAppMode(mode)) throw new ApiProblem(400, "Choose a billing app.");
  return mode;
}
