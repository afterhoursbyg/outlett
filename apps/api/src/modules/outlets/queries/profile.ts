import { isPinUser } from "@outlett/auth/pin";

import { requireOutletContext } from "../../auth/session";

export async function loadOutletProfileData(routeParams: { outletSlug: string }) {
  const params = routeParams;
  const { outletSlug } = params;
  const { session, access } = await requireOutletContext(outletSlug);
  const pin = await isPinUser(session.user.id);
  return { session: { user: { name: session.user.name, email: session.user.email } }, access, pin };
}

export type OutletProfileData = Awaited<ReturnType<typeof loadOutletProfileData>>;
