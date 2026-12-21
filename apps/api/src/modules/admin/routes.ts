import type { MountRoute } from "../../server/express-route";
import * as dashboardAdminOperationRoute from "./controllers/admin-operation";
import * as dashboardAdminRoute from "./controllers/admin";

export function registerAdminRoutes(mount: MountRoute) {
  mount("/api/dashboard/admin/:operation", dashboardAdminOperationRoute);
  mount("/api/dashboard/admin", dashboardAdminRoute);
}
