import { can } from "@outlett/auth/permissions";
import { respond } from "../../../server/http";
import { requireOutletContext, requirePermission } from "../../auth/session";
import { listTables } from "../../billing/services/billing";

async function loadMenuTablesData(outletSlug: string) {
  const { access, ctx, subOutlet } = await requireOutletContext(outletSlug);
  requirePermission(access.role, ["item:write"]);
  if (subOutlet.outletStock || !subOutlet.dineInEnabled) return { view: "restricted" as const, subOutlet };

  const tables = await listTables(ctx);
  return { view: "main" as const, outletSlug, subOutlet, tables, canWrite: !ctx.isPlatformAdmin && can(access.role, "item:write") };
}

export type MenuTablesData = Awaited<ReturnType<typeof loadMenuTablesData>>;

export function GET(_request: Request, { params }: { params: { outletSlug: string } }) {
  return respond(() => loadMenuTablesData(params.outletSlug));
}
