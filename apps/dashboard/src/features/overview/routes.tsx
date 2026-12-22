import { lazy } from "react";
import type { RouteObject } from "react-router";

const OutletDashboardPage = lazy(() => import("./overview-page"));

const DashboardOrdersPage = lazy(() => import("./orders-page"));

export const overviewOutletRoutes: RouteObject[] = [
  { index: true, element: <OutletDashboardPage /> },
  { path: "orders", element: <DashboardOrdersPage /> },
];
