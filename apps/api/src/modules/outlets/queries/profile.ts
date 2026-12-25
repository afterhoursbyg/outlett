import { BILLING_ROLES } from "@outlett/auth/billing-permissions";
import { findBillingAppAssignment } from "../../billing/repositories/app-assignments";
import { isPinUser } from "@outlett/auth/pin";

import { requireOutletContext } from "../../auth/session";

export async function loadOutletProfileData(routeParams: { outletSlug: string }) {
  const params = routeParams;
  const { outletSlug } = params;
  const { session, access } = await requireOutletContext(outletSlug);
  const pin = await isPinUser(session.user.id);
  const appPins = pin ? [] : (await Promise.all(BILLING_ROLES.map(async (role) => {
    const assignment = await findBillingAppAssignment(session.user.id, role, { slug: outletSlug });
    return assignment ? { role, configured: Boolean(assignment.pinHash) } : null;
  }))).filter((entry) => entry !== null);
  return { appPins, session: { user: { name: session.user.name, email: session.user.email } }, access, pin };
}

export type OutletProfileData = Awaited<ReturnType<typeof loadOutletProfileData>>;
