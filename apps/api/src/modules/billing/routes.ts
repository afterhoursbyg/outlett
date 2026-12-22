import * as dineInStaff from "./controllers/dine-in-staff";
import type { MountRoute } from "../../server/express-route";
import * as billingHomeRoute from "./controllers/billing-home";
import * as billingOrdersOperationRoute from "./controllers/billing-orders-operation";
import * as dashboardBillerAppOperationRoute from "./controllers/biller-app-operation";
import * as dashboardOutletBillerAppRoute from "./controllers/biller-app";
import * as outletAvailabilityRoute from "./controllers/outlet-availability";
import * as outletBillsRoute from "./controllers/outlet-bills";
import * as outletFloorRoute from "./controllers/outlet-floor";
import * as outletLiveRoute from "./controllers/outlet-live";
import * as outletMenuRoute from "./controllers/outlet-menu";
import * as outletOrdersLogsRoute from "./controllers/outlet-orders-logs";
import * as outletOrdersRoute from "./controllers/outlet-orders";
import * as outletSessionRoute from "./controllers/outlet-session";

export function registerBillingRoutes(mount: MountRoute) {
  mount("/api/billing/dine-in/:operation", dineInStaff);
  mount("/api/billing/home", billingHomeRoute);
  mount("/api/billing/orders/:operation", billingOrdersOperationRoute);
  mount("/api/dashboard/biller-app/:operation", dashboardBillerAppOperationRoute);
  mount("/api/dashboard/outlet/:outletSlug/biller-app", dashboardOutletBillerAppRoute);
  mount("/api/outlet/:outletSlug/availability", outletAvailabilityRoute);
  mount("/api/outlet/:outletSlug/bills", outletBillsRoute);
  mount("/api/outlet/:outletSlug/floor", outletFloorRoute);
  mount("/api/outlet/:outletSlug/live", outletLiveRoute);
  mount("/api/outlet/:outletSlug/menu", outletMenuRoute);
  mount("/api/outlet/:outletSlug/orders/:orderId/logs", outletOrdersLogsRoute);
  mount("/api/outlet/:outletSlug/orders/:orderId", outletOrdersRoute);
  mount("/api/outlet/:outletSlug/session", outletSessionRoute);
}
