import { lazy } from "react";
import type { RouteObject } from "react-router";

const ReportPage = lazy(() => import("./report-page"));
const OtherReportsPage = lazy(() => import("./all-page"));
const DayEndPage = lazy(() => import("./day-end-page"));

export const reportsOutletRoutes: RouteObject[] = [
  { path: "reports/all/:report", element: <ReportPage /> },
  { path: "reports/all", element: <OtherReportsPage /> },
  { path: "reports/day-end", element: <DayEndPage /> },
];
