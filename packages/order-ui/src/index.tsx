import { BrowserRouter } from "react-router";
import { Toaster } from "@ui/toast";
import { TooltipProvider } from "@ui/tooltip";
import { QueryProvider } from "./app/query-provider";
import { OfflineBanner, ServiceWorker } from "./app/pwa";
import { OrderRoutes, type OrderAppProps } from "./app/routes";
import "./app/globals.css";

export function OrderApp(props: OrderAppProps) {
  return (
    <QueryProvider>
      <TooltipProvider>
        <OfflineBanner />
        <BrowserRouter>
          <OrderRoutes {...props} />
        </BrowserRouter>
        <Toaster />
      </TooltipProvider>
      <ServiceWorker />
    </QueryProvider>
  );
}
