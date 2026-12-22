import { can } from "@outlett/auth/permissions";
import { requireOutletContext, requirePermission } from "../../auth/session";
import { listMenuVariants } from "../services/menu";

export async function loadMenuVariantsData({ outletSlug }: { outletSlug: string }) {
  const { access, ctx, subOutlet } = await requireOutletContext(outletSlug);
  requirePermission(access.role, ["item:write"]);
  if (subOutlet.outletStock) return { view: "restricted" as const, subOutlet };

  const variants = await listMenuVariants(ctx);
  return { view: "main" as const, outletSlug, canWrite: !ctx.isPlatformAdmin && can(access.role, "item:write"), variants };
}

export type MenuVariantsData = Awaited<ReturnType<typeof loadMenuVariantsData>>;
