import type { MountRoute } from "../../server/express-route";
import * as dashboardOutletTeamRoute from "./controllers/team";
import * as dashboardTeamOperationRoute from "./controllers/team-operation";

export function registerTeamRoutes(mount: MountRoute) {
  mount("/api/dashboard/outlet/:outletSlug/team", dashboardOutletTeamRoute);
  mount("/api/dashboard/team/:operation", dashboardTeamOperationRoute);
}
