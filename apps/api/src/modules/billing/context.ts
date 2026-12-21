import { ApiProblem } from "../../server/errors";

import { canUseBillingApp, isBillingAppMode, type BillingAppMode } from "@outlett/auth/billing-permissions";
import { requireOutletContext } from "../auth/session";

/**
 * The signed-in person's billing context for the outlet in the URL.
 * Standalone apps require an assigned billing role and explicitly granted permissions.
 */
export async function requireBillingContext(outletSlug: string, mode?: BillingAppMode) {
  const base = await requireOutletContext(outletSlug);
  if (!canUseBillingApp(base.access.role, base.ctx.billingPermissions, mode)) {
    throw new ApiProblem(403, "Ask an outlet owner to grant access in Dashboard → Billing.", "/no-access");
  }
  const locations = base.subOutlets.filter((s) => !s.outletStock);
  const allowed = new Set(base.ctx.billingPermissions);
  return { session: base.session, access: base.access, ctx: base.ctx, subOutlet: base.subOutlet, locations, allowed };
}

export function billingModeFromRequest(request: Request) {
  const mode = new URL(request.url).searchParams.get("mode");
  if (!isBillingAppMode(mode)) throw new ApiProblem(400, "Choose a billing app.");
  return mode;
}
