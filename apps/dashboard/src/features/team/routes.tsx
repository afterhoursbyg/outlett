import { lazy } from "react";
import type { RouteObject } from "react-router";

const TeamPage = lazy(() => import("./team-page"));

export const teamOutletRoutes: RouteObject[] = [
  { path: "team", element: <TeamPage /> },
];
