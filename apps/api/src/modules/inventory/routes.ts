import type { MountRoute } from "../../server/express-route";
import * as dashboardInventoryOperationRoute from "./controllers/inventory-operation";
import * as dashboardOutletInventoryCategoriesRoute from "./controllers/categories";
import * as dashboardOutletInventoryClosingRoute from "./controllers/closing";
import * as dashboardOutletInventoryProductsRoute from "./controllers/products";
import * as dashboardOutletInventoryPurchasesInvoiceRoute from "./controllers/purchases-invoice";
import * as dashboardOutletInventoryPurchasesRoute from "./controllers/purchases";
import * as dashboardOutletInventoryRawMaterialsRoute from "./controllers/raw-materials";
import * as dashboardOutletInventoryReportsRoute from "./controllers/reports";
import * as dashboardOutletInventoryStockRoute from "./controllers/stock";
import * as dashboardOutletInventoryTransfersRoute from "./controllers/transfers";
import * as dashboardOutletInventoryUnitsRoute from "./controllers/units";
import * as dashboardOutletInventoryVendorsQrRoute from "./controllers/vendors-qr";
import * as dashboardOutletInventoryVendorsRoute from "./controllers/vendors";
import * as dashboardOutletInventoryWastageRoute from "./controllers/wastage";

export function registerInventoryRoutes(mount: MountRoute) {
  mount("/api/dashboard/inventory/:operation", dashboardInventoryOperationRoute);
  mount("/api/dashboard/outlet/:outletSlug/inventory/categories", dashboardOutletInventoryCategoriesRoute);
  mount("/api/dashboard/outlet/:outletSlug/inventory/closing", dashboardOutletInventoryClosingRoute);
  mount("/api/dashboard/outlet/:outletSlug/inventory/products", dashboardOutletInventoryProductsRoute);
  mount("/api/dashboard/outlet/:outletSlug/inventory/purchases/invoice/:date", dashboardOutletInventoryPurchasesInvoiceRoute);
  mount("/api/dashboard/outlet/:outletSlug/inventory/purchases", dashboardOutletInventoryPurchasesRoute);
  mount("/api/dashboard/outlet/:outletSlug/inventory/raw-materials", dashboardOutletInventoryRawMaterialsRoute);
  mount("/api/dashboard/outlet/:outletSlug/inventory/reports", dashboardOutletInventoryReportsRoute);
  mount("/api/dashboard/outlet/:outletSlug/inventory/stock", dashboardOutletInventoryStockRoute);
  mount("/api/dashboard/outlet/:outletSlug/inventory/transfers", dashboardOutletInventoryTransfersRoute);
  mount("/api/dashboard/outlet/:outletSlug/inventory/units", dashboardOutletInventoryUnitsRoute);
  mount("/api/dashboard/outlet/:outletSlug/inventory/vendors/:supplierId/qr", dashboardOutletInventoryVendorsQrRoute);
  mount("/api/dashboard/outlet/:outletSlug/inventory/vendors", dashboardOutletInventoryVendorsRoute);
  mount("/api/dashboard/outlet/:outletSlug/inventory/wastage", dashboardOutletInventoryWastageRoute);
}
