import { billingJson } from "../http";
import { ServiceError } from "@outlett/auth/context";
import { searchOrders } from "../services/billing";
import { orderSearchSchema } from "@outlett/validators/billing";

/** The Orders screen: today's orders, or those matching the search filters in the query string. */
export async function GET(request: Request, { params }: { params: { outletSlug: string } }) {
  const p = params;
  const parsed = orderSearchSchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  return billingJson(p.outletSlug, ({ ctx }) => {
    if (!parsed.success) throw new ServiceError(parsed.error.issues[0]?.message ?? "Check the search and try again.");
    return searchOrders(ctx, parsed.data);
  });
}
