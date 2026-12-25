import { ApiProblem } from "../../../server/errors";
import { billingJson } from "../http";
import { getLiveOrders } from "../services/billing";

export async function GET(_request: Request, { params }: { params: { outletSlug: string } }) {
  const p = params;
  return billingJson(p.outletSlug, ({ ctx, subOutlet }) => {
    if (!subOutlet.liveViewEnabled) throw new ApiProblem(403, "Live view is turned off for this sub-outlet.");
    return getLiveOrders(ctx);
  });
}
