import type { MountRoute } from "../../server/express-route";
import * as dashboardOutletReportsAllReportRoute from "./controllers/reports-all-report";
import * as dashboardOutletReportsAllRoute from "./controllers/reports-all";
import * as dashboardOutletReportsDayEndRoute from "./controllers/reports-day-end";

export function registerReportingRoutes(mount: MountRoute) {
  mount("/api/dashboard/outlet/:outletSlug/reports/all/:report", dashboardOutletReportsAllReportRoute);
  mount("/api/dashboard/outlet/:outletSlug/reports/all", dashboardOutletReportsAllRoute);
  mount("/api/dashboard/outlet/:outletSlug/reports/day-end", dashboardOutletReportsDayEndRoute);
}
