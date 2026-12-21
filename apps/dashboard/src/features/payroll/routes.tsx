import { lazy } from "react";
import type { RouteObject } from "react-router";

const MySalaryPage = lazy(() => import("./my-salary-page"));
const SalariesPage = lazy(() => import("./salaries-page"));

export const payrollOutletRoutes: RouteObject[] = [
  { path: "my-salary", element: <MySalaryPage /> },
  { path: "salaries", element: <SalariesPage /> },
];
