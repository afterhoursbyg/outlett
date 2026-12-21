import { lazy } from "react";
import type { RouteObject } from "react-router";

const ProfilePage = lazy(() => import("./account-profile-page"));
const OutletProfilePage = lazy(() => import("./outlet-profile-page"));

export const profileRoutes: RouteObject[] = [
  { path: "account/profile", element: <ProfilePage /> },
];

export const profileOutletRoutes: RouteObject[] = [
  { path: "profile", element: <OutletProfilePage /> },
];
