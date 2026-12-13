import { billingJson } from "@/server/api";
import { getLiveOrders } from "@outlett/services/billing";

export async function GET(_request: Request, { params }: { params: Promise<{ outletSlug: string }> }) {
  const p = await params;
  return billingJson(p.outletSlug, ({ ctx }) => getLiveOrders(ctx));
}
