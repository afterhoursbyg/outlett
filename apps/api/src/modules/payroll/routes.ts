import type { MountRoute } from "../../server/express-route";
import * as dashboardOutletMySalaryRoute from "./controllers/my-salary";
import * as dashboardOutletSalariesRoute from "./controllers/salaries";
import * as dashboardSalariesOperationRoute from "./controllers/salaries-operation";

export function registerPayrollRoutes(mount: MountRoute) {
  mount("/api/dashboard/outlet/:outletSlug/my-salary", dashboardOutletMySalaryRoute);
  mount("/api/dashboard/outlet/:outletSlug/salaries", dashboardOutletSalariesRoute);
  mount("/api/dashboard/salaries/:operation", dashboardSalariesOperationRoute);
}
