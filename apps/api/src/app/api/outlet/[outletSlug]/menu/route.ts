import { billingJson } from "@/server/api";
import { getBillingMenu } from "@outlett/services/billing";

export async function GET(_request: Request, { params }: { params: Promise<{ outletSlug: string }> }) {
  const p = await params;
  return billingJson(p.outletSlug, ({ ctx }) => getBillingMenu(ctx));
}
