import { respond } from "../../../server/http";
import { billingModeFromRequest } from "../context";
import { loadBillingHome } from "../queries/home";

export function GET(request: Request) {
  return respond(() => loadBillingHome(billingModeFromRequest(request)));
}
