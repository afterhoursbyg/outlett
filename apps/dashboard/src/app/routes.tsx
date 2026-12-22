import { DINE_IN_ORIGIN } from "@outlett/types/menu";
import { lazy } from "react";
import { Navigate, useLocation, useParams, useRoutes, type RouteObject } from "react-router";
import { NotFoundPage } from "@ui/not-found";
import { adminRoutes } from "../features/admin/routes";
import { authRoutes } from "../features/auth/routes";
import { billingOutletRoutes } from "../features/billing/routes";
import { inventoryOutletRoutes } from "../features/inventory/routes";
import { menuOutletRoutes, menuRoutes } from "../features/menu/routes";
import { overviewOutletRoutes } from "../features/overview/routes";
import { payrollOutletRoutes } from "../features/payroll/routes";
import { profileOutletRoutes, profileRoutes } from "../features/profile/routes";
import { reportsOutletRoutes } from "../features/reports/routes";
import { salesOutletRoutes } from "../features/sales/routes";
import { teamOutletRoutes } from "../features/team/routes";
import OutletLayout from "./outlet-layout";

const HomePage = lazy(() => import("./home-page"));

function LegacyOutlet() {
  const { "*": rest } = useParams();
  const { search, hash } = useLocation();
  return <Navigate replace to={`/outlet/${rest ?? ""}${search}${hash}`} />;
}

function OutletRedirect({ section }: { section: string }) {
  const { outletSlug, "*": rest } = useParams();
  const { search, hash } = useLocation();
  return <Navigate replace to={`/outlet/${outletSlug}/${section}${rest ? `/${rest}` : ""}${search}${hash}`} />;
}

const routes: RouteObject[] = [
  { index: true, element: <HomePage /> },
  ...authRoutes,
  ...adminRoutes,
  ...menuRoutes,
  ...profileRoutes,
  { path: "o/*", element: <LegacyOutlet /> },
  {
    path: "outlet/:outletSlug",
    element: <OutletLayout />,
    children: [
      { path: "reports", element: <OutletRedirect section="reports/day-end" /> },
      { path: "inventory/items", element: <OutletRedirect section="inventory/raw-materials" /> },
      { path: "inventory/suppliers/*", element: <OutletRedirect section="inventory/vendors" /> },
      ...overviewOutletRoutes,
      ...billingOutletRoutes,
      ...inventoryOutletRoutes,
      ...menuOutletRoutes,
      ...payrollOutletRoutes,
      ...profileOutletRoutes,
      ...reportsOutletRoutes,
      ...salesOutletRoutes,
      ...teamOutletRoutes,
    ],
  },
  { path: "*", element: <NotFoundPage /> },
];

export function DashboardRoutes() {
  return useRoutes(window.location.origin === DINE_IN_ORIGIN ? [...menuRoutes, { path: "*", element: <NotFoundPage message="Scan the QR code on your table to open the menu." /> }] : routes);
}
