import { loadOutletDashboardData } from "../queries/overview";
import { respond } from "../../../server/http";
import { readSalesRange } from "../../billing/schemas/sales-range";

export function GET(request: Request, { params }: { params: { outletSlug: string } }) {
  return respond(() => loadOutletDashboardData(params, readSalesRange(request)));
}
