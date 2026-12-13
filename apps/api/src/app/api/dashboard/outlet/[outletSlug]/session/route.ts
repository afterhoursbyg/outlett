import { cookies } from "next/headers";
import { requireOutletContext } from "../../../../../../server/session";
import { getNavCounts } from "@outlett/services/dashboard";
import { respond } from "@/server/http";

export async function GET(_request: Request, { params }: { params: Promise<{ outletSlug: string }> }) {
  const { outletSlug } = await params;
  return respond(async () => {
    const { session, access, ctx, subOutlets, outletStock } = await requireOutletContext(outletSlug);
    const [counts, jar] = await Promise.all([getNavCounts(ctx), cookies()]);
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
      initialCollapsed: jar.get("outlett_sidebar")?.value === "collapsed",
    };
  });
}
