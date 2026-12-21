import { billingJson } from "../http";
import { getLiveOrders } from "../services/billing";

export async function GET(_request: Request, { params }: { params: { outletSlug: string } }) {
  const p = params;
  return billingJson(p.outletSlug, ({ ctx }) => getLiveOrders(ctx));
}
