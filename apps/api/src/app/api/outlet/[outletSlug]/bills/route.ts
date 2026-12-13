import { billingJson } from "@/server/api";
import { ServiceError } from "@outlett/auth/context";
import { searchOrders } from "@outlett/services/billing";
import { orderSearchSchema } from "@outlett/validators/billing";

/** The Orders screen: today's orders, or those matching the search filters in the query string. */
export async function GET(request: Request, { params }: { params: Promise<{ outletSlug: string }> }) {
  const p = await params;
  const parsed = orderSearchSchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  return billingJson(p.outletSlug, ({ ctx }) => {
    if (!parsed.success) throw new ServiceError(parsed.error.issues[0]?.message ?? "Check the search and try again.");
    return searchOrders(ctx, parsed.data);
  });
}
