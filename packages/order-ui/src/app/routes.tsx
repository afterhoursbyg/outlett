import type { ReactNode } from "react";
import { NotFoundPage } from "@ui/not-found";
import { useQuery } from "@tanstack/react-query";
import { Navigate, Outlet, Route, Routes, useLocation, useParams } from "react-router";
import { ApiError, apiJson } from "@outlett/api-client";

import NoAccessPage from "../features/auth/no-access-page";
import SignInPage from "../features/auth/sign-in-page";
import { BillsScreen } from "../features/bills/bills-screen";
import { FloorScreen } from "../features/floor/floor-screen";
import { ItemsScreen } from "../features/availability/items-screen";
import { OrderSkeleton } from "../shared/ui/loading";
import { LiveScreen } from "../features/floor/live-screen";
import { OperationsScreen } from "../features/operations/operations-screen";
import { OrderRoute } from "../features/orders/order-route";
import { BillingRealtime } from "../features/orders/billing-realtime";
import { BillingShell } from "./shell";
import { billingKeys } from "../shared/outlet-api";
import { BillingSessionProvider, useBilling, type BillingSession } from "../shared/outlet-session";

type Mode = BillingSession["mode"];
function RequestState({ error, captain }: { error: Error | null; captain?: boolean }) {
  const { pathname } = useLocation();
  const page = pathname.split("/")[3];
  const layout = page === "order" || page === "bills" || page === "live" || page === "items" || page === "operations" || page === "settings" ? page : "floor";
  if (error instanceof ApiError && error.destination) return <Navigate replace to={error.destination} />;
  if (error instanceof ApiError && error.status === 404) return <NotFoundPage />;
  return error ? <p role="alert" className="p-6 text-sm">{error.message}</p> : <OrderSkeleton layout={layout} shell captain={captain} />;
}

function Home({ mode }: { mode: Mode }) {
  const { data, error } = useQuery({
    queryKey: ["home", mode],
    staleTime: 0,
    gcTime: 0,
    queryFn: ({ signal }) => apiJson<{ destination: string }>(`/api/billing/home?mode=${mode}`, { signal }),
  });
  return data ? <Navigate replace to={data.destination} /> : <RequestState error={error} captain={mode === "captain"} />;
}

function OutletLayout({ mode }: { mode: Mode }) {
  const { outletSlug } = useParams<{ outletSlug: string }>();
  const { data, error } = useQuery({
    queryKey: billingKeys.session(outletSlug!, mode),
    staleTime: 0,
    gcTime: 0,
    queryFn: ({ signal }) => apiJson<Omit<BillingSession, "mode">>(`/api/outlet/${encodeURIComponent(outletSlug!)}/session?mode=${mode}`, { signal }),
    retry: false,
  });
  if (!data || error instanceof ApiError && error.status < 500) return <RequestState error={error} captain={mode === "captain"} />;
  return (
    <BillingSessionProvider value={{ ...data, mode }}>
      <BillingRealtime />
      <BillingShell><Outlet /></BillingShell>
    </BillingSessionProvider>
  );
}

function Permission({ permission, children }: { permission: Parameters<ReturnType<typeof useBilling>["can"]>[0]; children: React.ReactNode }) {
  const { base, can } = useBilling();
  return can(permission) ? children : <Navigate replace to={base} />;
}

function OutletIndex() {
  const { base, dineInEnabled, defaultOrderType } = useBilling();
  if (dineInEnabled) return <FloorScreen />;
  if (defaultOrderType) return <Navigate replace to={`${base}/order`} />;
  return <p className="p-6 text-sm text-muted-foreground">No order types are available at this sub-outlet.</p>;
}

function LiveRoute() {
  const { base, liveViewEnabled } = useBilling();
  return liveViewEnabled ? <LiveScreen /> : <Navigate replace to={base} />;
}

export type OrderAppProps = { mode: "pos"; settings?: never } | { mode: "captain"; settings: ReactNode };

export function OrderRoutes({ mode, settings }: OrderAppProps) {
  return (
    <Routes>
      <Route index element={<Home mode={mode} />} />
      <Route path="sign-in" element={<SignInPage mode={mode} />} />
      <Route path="no-access" element={<NoAccessPage mode={mode} />} />
      <Route path="outlet/:outletSlug" element={<OutletLayout mode={mode} />}>
        <Route index element={<OutletIndex />} />
        <Route path="live" element={<LiveRoute />} />
        <Route path="order" element={<OrderRoute />} />
        <Route path="order/:orderId" element={<OrderRoute />} />
        <Route path="operations" element={<OperationsScreen />} />
        <Route path="items" element={<Permission permission="menu:onoff"><ItemsScreen /></Permission>} />
        <Route path="bills" element={<Permission permission="bill:reports"><BillsScreen /></Permission>} />
        {mode === "captain" && settings && <Route path="settings" element={settings} />}
        <Route path="*" element={<NotFoundPage />} />
      </Route>
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
