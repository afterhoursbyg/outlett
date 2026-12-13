import { billingModeFromRequest, requireBillingContext } from "@/server/context";
import { respond } from "@/server/http";
import { roleLabel } from "@outlett/auth/permissions";

export async function GET(request: Request, { params }: { params: Promise<{ outletSlug: string }> }) {
  const { outletSlug } = await params;
  return respond(async () => {
    const { session, access, subOutlet, locations, allowed } = await requireBillingContext(outletSlug, billingModeFromRequest(request));
    return {
      outletSlug,
      outletName: access.outletName,
      subOutlet: { id: subOutlet.id, name: subOutlet.name },
      locations: locations.map(({ id, name }) => ({ id, name })),
      userName: session.user.name,
      roleLabel: roleLabel(access.role),
      allowed: [...allowed],
    };
  });
}
