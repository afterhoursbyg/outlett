import { billingJson } from "@/server/api";
import { getOrder } from "@outlett/services/billing";

export async function GET(_request: Request, { params }: { params: Promise<{ outletSlug: string; orderId: string }> }) {
  const p = await params;
  return billingJson(p.outletSlug, ({ ctx }) => /^[0-9a-f-]{36}$/i.test(p.orderId) ? getOrder(ctx, p.orderId) : Promise.resolve(null));
}
