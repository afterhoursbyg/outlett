import { respond } from "@/server/http";
import { requireOutletContext } from "../../../../../../../../../server/session";
import { getSupplierQr } from "@outlett/services/suppliers";

/** Serves a supplier's payment QR to signed-in members of the outlet only. */
async function download(_: Request, { params }: RouteContext<"/api/dashboard/outlet/[outletSlug]/inventory/vendors/[supplierId]/qr">) {
  const { outletSlug, supplierId } = await params;
  const { ctx } = await requireOutletContext(outletSlug);
  const qr = await getSupplierQr(ctx, supplierId);
  if (!qr) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(qr.bytes), {
    headers: { "Content-Type": qr.type, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
  });
}

export function GET(...args: Parameters<typeof download>) {
  return respond(() => download(...args));
}
