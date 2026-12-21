import type { MountRoute } from "../../server/express-route";
import * as dashboardOutletSalesRoute from "./controllers/sales";
import * as dashboardSalesOperationRoute from "./controllers/sales-operation";

export function registerSalesRoutes(mount: MountRoute) {
  mount("/api/dashboard/outlet/:outletSlug/sales", dashboardOutletSalesRoute);
  mount("/api/dashboard/sales/:operation", dashboardSalesOperationRoute);
}
