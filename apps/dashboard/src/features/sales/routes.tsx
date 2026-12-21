import { lazy } from "react";
import type { RouteObject } from "react-router";

const SalesPage = lazy(() => import("./sales-page"));

export const salesOutletRoutes: RouteObject[] = [
  { path: "sales", element: <SalesPage /> },
];
