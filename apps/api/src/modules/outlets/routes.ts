import type { MountRoute } from "../../server/express-route";
import * as dashboardHomeRoute from "./controllers/home";
import * as dashboardOutletOverviewRoute from "./controllers/overview";
import * as dashboardOutletOrdersRoute from "./controllers/orders";
import * as dashboardOutletProfileRoute from "./controllers/profile";
import * as dashboardOutletSessionRoute from "./controllers/session";
import * as dashboardOutletSubOutletsRoute from "./controllers/sub-outlets";

export function registerOutletsRoutes(mount: MountRoute) {
  mount("/api/dashboard/home", dashboardHomeRoute);
  mount("/api/dashboard/outlet/:outletSlug/overview", dashboardOutletOverviewRoute);
  mount("/api/dashboard/outlet/:outletSlug/orders", dashboardOutletOrdersRoute);
  mount("/api/dashboard/outlet/:outletSlug/profile", dashboardOutletProfileRoute);
  mount("/api/dashboard/outlet/:outletSlug/session", dashboardOutletSessionRoute);
  mount("/api/dashboard/outlet/:outletSlug/sub-outlets", dashboardOutletSubOutletsRoute);
}
