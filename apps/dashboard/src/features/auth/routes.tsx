import { lazy } from "react";
import type { RouteObject } from "react-router";

const SignInPage = lazy(() => import("./sign-in-page"));

export const authRoutes: RouteObject[] = [
  { path: "sign-in", element: <SignInPage /> },
];
