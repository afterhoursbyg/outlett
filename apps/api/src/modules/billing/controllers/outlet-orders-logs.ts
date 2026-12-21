import { billingJson } from "../http";
import { getOrderLogs } from "../services/billing";

/** The change history of one order, for the Logs button on the Orders screen. */
export async function GET(_request: Request, { params }: { params: { outletSlug: string; orderId: string } }) {
  const p = params;
  return billingJson(p.outletSlug, ({ ctx }) => /^[0-9a-f-]{36}$/i.test(p.orderId) ? getOrderLogs(ctx, p.orderId) : Promise.resolve([]));
}
