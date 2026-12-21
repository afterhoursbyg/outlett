import { lazy } from "react";
import type { RouteObject } from "react-router";

const BillerAppPage = lazy(() => import("./biller-app-page"));

export const billingOutletRoutes: RouteObject[] = [
  { path: "biller-app", element: <BillerAppPage /> },
];
