import { useCallback, useLayoutEffect, useState } from "react";
import { useOutletEvents } from "@outlett/api-client/realtime";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation, useParams, useSearchParams } from "react-router";
import { ApiError, apiJson } from "@outlett/api-client";
import { Toaster } from "@ui/toast";
import { TooltipProvider } from "@ui/tooltip";
import { orderTypeSchema } from "@outlett/validators/billing";

import NoAccessPage from "./app/no-access/page";
import SignInPage from "./app/sign-in/page";
import { BillsScreen } from "./components/bills-screen";
import { FloorScreen } from "./components/floor-screen";
import { ItemsScreen } from "./components/items-screen";
import { OrderSkeleton } from "./components/loading";
import { LiveScreen } from "./components/live-screen";
import { OperationsScreen } from "./components/operations-screen";
import { OrderScreen } from "./components/order-screen";
import { QueryProvider } from "./components/providers";
import { OfflineBanner, ServiceWorker } from "./components/pwa";
import { SettingsScreen } from "./components/settings-screen";
import { BillingShell } from "./components/shell";
import { BillingSessionProvider, useBilling, type BillingSession } from "./lib/billing-client";
import "./app/globals.css";

type Mode = BillingSession["mode"];
const captainThemeKey = "outlett-captain-theme";

function prefersCaptainDark() {
  try {
    return window.localStorage.getItem(captainThemeKey) === "dark";
  } catch {
    return false;
  }
}

function RequestState({ error, captain }: { error: Error | null; captain?: boolean }) {
  const { pathname } = useLocation();
  const page = pathname.split("/")[3];
  const layout = page === "order" || page === "bills" || page === "live" || page === "items" || page === "operations" || page === "settings" ? page : "floor";
  if (error instanceof ApiError && error.destination) return <Navigate replace to={error.destination} />;
  return error ? <p role="alert" className="p-6 text-sm">{error.message}</p> : <OrderSkeleton layout={layout} shell captain={captain} />;
}

function Home({ mode }: { mode: Mode }) {
  const { data, error } = useQuery({
    queryKey: ["home", mode],
    queryFn: ({ signal }) => apiJson<{ destination: string }>(`/api/billing/home?mode=${mode}`, { signal }),
  });
  return data ? <Navigate replace to={data.destination} /> : <RequestState error={error} captain={mode === "captain"} />;
}

function OrderEvents({ outletSlug }: { outletSlug: string }) {
  const client = useQueryClient();
  const invalidate = useCallback(() => {
    void client.invalidateQueries({ queryKey: ["billing", outletSlug] });
    void client.invalidateQueries({ queryKey: ["session", outletSlug] });
  }, [client, outletSlug]);
  useOutletEvents(outletSlug, invalidate);
  return null;
}

function OutletLayout({ mode }: { mode: Mode }) {
  const { outletSlug } = useParams<{ outletSlug: string }>();
  const { data, error } = useQuery({
    queryKey: ["session", outletSlug, mode],
    queryFn: ({ signal }) => apiJson<Omit<BillingSession, "mode">>(`/api/outlet/${encodeURIComponent(outletSlug!)}/session?mode=${mode}`, { signal }),
    retry: false,
  });
  if (!data || error instanceof ApiError && error.destination) return <RequestState error={error} captain={mode === "captain"} />;
  return <BillingSessionProvider value={{ ...data, mode }}><OrderEvents outletSlug={data.outletSlug} /><BillingShell><Outlet /></BillingShell></BillingSessionProvider>;
}

function OrderRoute() {
  const { orderId } = useParams<{ orderId: string }>();
  const [search] = useSearchParams();
  const { base, can } = useBilling();
  if (orderId) return /^[0-9a-f-]{36}$/i.test(orderId)
    ? <OrderScreen key={orderId} orderId={orderId} autoPrint={search.get("print") === "bill"} showAmounts={search.get("view") === "bill"} editBill={search.get("edit") === "bill"} />
    : <NotFound />;
  if (!can("order:take")) return <Navigate replace to={base} />;
  const type = orderTypeSchema.safeParse(search.get("type") ?? "TAKEAWAY");
  if (!type.success) return <NotFound />;
  const table = search.get("table");
  const tableId = table && /^[0-9a-f-]{36}$/i.test(table) ? table : undefined;
  return <OrderScreen key={`${type.data}:${tableId ?? ""}`} orderId={null} initialType={type.data} initialTableId={tableId} />;
}

function NotFound() {
  return <p className="p-6">Page not found.</p>;
}

function Permission({ permission, children }: { permission: Parameters<ReturnType<typeof useBilling>["can"]>[0]; children: React.ReactNode }) {
  const { base, can } = useBilling();
  return can(permission) ? children : <Navigate replace to={base} />;
}

export function OrderApp({ mode }: { mode: Mode }) {
  const captain = mode === "captain";
  const [dark, setDark] = useState(() => captain && prefersCaptainDark());

  useLayoutEffect(() => {
    if (!captain || !dark) return;
    const root = document.documentElement;
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    const themeColor = meta?.content;
    root.dataset.theme = "dark";
    if (meta) meta.content = getComputedStyle(root).getPropertyValue("--background").trim();
    return () => {
      delete root.dataset.theme;
      if (meta && themeColor !== undefined) meta.content = themeColor;
    };
  }, [captain, dark]);

  function changeTheme(next: boolean) {
    setDark(next);
    try {
      window.localStorage.setItem(captainThemeKey, next ? "dark" : "light");
    } catch {
      // The theme still applies for this session if storage is unavailable.
    }
  }

  return (
    <QueryProvider>
      <TooltipProvider>
        <OfflineBanner />
        <BrowserRouter>
          <Routes>
            <Route index element={<Home mode={mode} />} />
            <Route path="sign-in" element={<SignInPage mode={mode} />} />
            <Route path="no-access" element={<NoAccessPage mode={mode} />} />
            <Route path="outlet/:outletSlug" element={<OutletLayout mode={mode} />}>
              <Route index element={<FloorScreen />} />
              <Route path="live" element={<LiveScreen />} />
              <Route path="operations" element={<OperationsScreen />} />
              <Route path="items" element={<Permission permission="menu:onoff"><ItemsScreen /></Permission>} />
              <Route path="bills" element={<Permission permission="bill:reports"><BillsScreen /></Permission>} />
              <Route path="order" element={<OrderRoute />} />
              <Route path="order/:orderId" element={<OrderRoute />} />
              {captain && <Route path="settings" element={<SettingsScreen dark={dark} onThemeChange={changeTheme} />} />}
              <Route path="*" element={<NotFound />} />
            </Route>
            <Route path="*" element={<NotFound />} />
          </Routes>
        </BrowserRouter>
        <Toaster />
      </TooltipProvider>
      <ServiceWorker />
    </QueryProvider>
  );
}
