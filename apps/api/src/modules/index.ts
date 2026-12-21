import type { MountRoute } from "../server/express-route";
import { registerAdminRoutes } from "./admin/routes";
import { registerAuthRoutes } from "./auth/routes";
import { registerBillingRoutes } from "./billing/routes";
import { registerInventoryRoutes } from "./inventory/routes";
import { registerMenuRoutes } from "./menu/routes";
import { registerOutletsRoutes } from "./outlets/routes";
import { registerPayrollRoutes } from "./payroll/routes";
import { registerReportingRoutes } from "./reporting/routes";
import { registerSalesRoutes } from "./sales/routes";
import { registerTeamRoutes } from "./team/routes";

export function registerRoutes(mount: MountRoute) {
  registerAdminRoutes(mount);
  registerAuthRoutes(mount);
  registerBillingRoutes(mount);
  registerInventoryRoutes(mount);
  registerMenuRoutes(mount);
  registerOutletsRoutes(mount);
  registerPayrollRoutes(mount);
  registerReportingRoutes(mount);
  registerSalesRoutes(mount);
  registerTeamRoutes(mount);
}
