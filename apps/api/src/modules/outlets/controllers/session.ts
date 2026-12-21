import { requestCookie } from "../../../server/request-context";
import { requireOutletContext } from "../../auth/session";
import { getNavCounts } from "../services/dashboard";
import { respond } from "../../../server/http";

export async function GET(_request: Request, { params }: { params: { outletSlug: string } }) {
  const { outletSlug } = params;
  return respond(async () => {
    const { session, access, ctx, subOutlets, outletStock } = await requireOutletContext(outletSlug);
    const counts = await getNavCounts(ctx);
    return {
      outletName: access.outletName,
      outletCode: access.outletCode,
      outletSlug: access.outletSlug,
      userName: session.user.name,
      role: access.role,
      isPlatformAdmin: ctx.isPlatformAdmin,
      counts,
      outletStore: outletStock,
      subOutlets: subOutlets.filter((location) => !location.outletStock),
      subOutletId: ctx.subOutletId,
      initialCollapsed: requestCookie("outlett_sidebar") === "collapsed",
    };
  });
}
