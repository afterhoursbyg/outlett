import { billingJson } from "../http";
import { getOrder } from "../services/billing";

export async function GET(_request: Request, { params }: { params: { outletSlug: string; orderId: string } }) {
  const p = params;
  return billingJson(p.outletSlug, ({ ctx }) => /^[0-9a-f-]{36}$/i.test(p.orderId) ? getOrder(ctx, p.orderId) : Promise.resolve(null));
}
