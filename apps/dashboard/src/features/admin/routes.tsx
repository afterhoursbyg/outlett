import { lazy } from "react";
import type { RouteObject } from "react-router";

const AdminPage = lazy(() => import("./admin-page"));

export const adminRoutes: RouteObject[] = [
  { path: "admin", element: <AdminPage /> },
];
