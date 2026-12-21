import type { MountRoute } from "../../server/express-route";
import * as authRoute from "./controllers/auth";
import * as billingSignInOperationRoute from "./controllers/billing-sign-in-operation";
import * as dashboardAccountProfileRoute from "./controllers/account-profile";
import * as dashboardSignInOperationRoute from "./controllers/sign-in-operation";

export function registerAuthRoutes(mount: MountRoute) {
  mount("/api/auth/*all", authRoute);
  mount("/api/billing/sign-in/:operation", billingSignInOperationRoute);
  mount("/api/dashboard/account/profile", dashboardAccountProfileRoute);
  mount("/api/dashboard/sign-in/:operation", dashboardSignInOperationRoute);
}
