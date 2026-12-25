import { BILLING_APP_ROLES, type BillingAppMode } from "@outlett/auth/billing-permissions";
import { getCurrentSession } from "../../auth/session";
import { findBillingAppAssignment } from "../repositories/app-assignments";

export async function loadBillingHome(mode: BillingAppMode) {
  const session = await getCurrentSession();
  if (!session) return { destination: "/sign-in" };

  const assignment = await findBillingAppAssignment(session.user.id, BILLING_APP_ROLES[mode]);
  return { destination: assignment ? `/outlet/${assignment.outletSlug}` : "/no-access" };
}
