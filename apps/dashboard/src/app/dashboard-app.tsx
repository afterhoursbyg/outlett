import { DINE_IN_ORIGIN } from "@outlett/types/menu";
import { Suspense, useEffect } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter } from "react-router";
import { Toaster } from "@ui/toast";
import { TooltipProvider } from "@ui/tooltip";
import { DashboardSkeleton } from "@/shared/ui/loading";
import { OfflineBanner, ServiceWorker } from "@/shared/pwa";
import { DashboardRoutes } from "./routes";

const client = new QueryClient({ defaultOptions: { queries: { gcTime: 5 * 60_000 } } });

export function DashboardApp() {
  useEffect(() => {
    const refresh = () => { void client.invalidateQueries({ queryKey: ["dashboard"] }); };
    window.addEventListener("outlett:changed", refresh);
    return () => window.removeEventListener("outlett:changed", refresh);
  }, []);

  return (
    <QueryClientProvider client={client}>
      <TooltipProvider>
        <OfflineBanner />
        <BrowserRouter>
          <Suspense fallback={<DashboardSkeleton shell />}>
            <DashboardRoutes />
          </Suspense>
        </BrowserRouter>
        <Toaster />
      </TooltipProvider>
      {window.location.origin !== DINE_IN_ORIGIN && <ServiceWorker />}
    </QueryClientProvider>
  );
}
