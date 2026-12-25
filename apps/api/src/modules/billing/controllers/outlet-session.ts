import { billingModeFromRequest, requireBillingContext } from "../context";
import { respond } from "../../../server/http";
import { roleLabel } from "@outlett/auth/permissions";

export async function GET(request: Request, { params }: { params: { outletSlug: string } }) {
  const { outletSlug } = params;
  return respond(async () => {
    const { session, access, subOutlet, locations, allowed } = await requireBillingContext(outletSlug, billingModeFromRequest(request));
    return {
      outletSlug,
      outletName: access.outletName,
      subOutlet: { id: subOutlet.id, name: subOutlet.name, dineInEnabled: subOutlet.dineInEnabled, pickupEnabled: subOutlet.pickupEnabled, deliveryEnabled: subOutlet.deliveryEnabled, liveViewEnabled: subOutlet.liveViewEnabled },
      locations: locations.map(({ id, name }) => ({ id, name })),
      userName: session.user.name,
      roleLabel: roleLabel(access.role),
      allowed: [...allowed],
    };
  });
}
