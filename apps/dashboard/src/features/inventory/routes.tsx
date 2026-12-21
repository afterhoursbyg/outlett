import { lazy } from "react";
import type { RouteObject } from "react-router";

const CategoriesPage = lazy(() => import("./categories-page"));
const ClosingPage = lazy(() => import("./closing-page"));
const InventoryPage = lazy(() => import("./inventory-page"));
const ProductsPage = lazy(() => import("./products-page"));
const PurchasesPage = lazy(() => import("./purchases-page"));
const RawMaterialsPage = lazy(() => import("./raw-materials-page"));
const ReportsPage = lazy(() => import("./reports-page"));
const StockPage = lazy(() => import("./stock-page"));
const TransfersPage = lazy(() => import("./transfers-page"));
const UnitsPage = lazy(() => import("./units-page"));
const VendorsPage = lazy(() => import("./vendors-page"));
const WastagePage = lazy(() => import("./wastage-page"));
const SubOutletsPage = lazy(() => import("./sub-outlets-page"));

export const inventoryOutletRoutes: RouteObject[] = [
  { path: "inventory/categories", element: <CategoriesPage /> },
  { path: "inventory/closing", element: <ClosingPage /> },
  { path: "inventory", element: <InventoryPage /> },
  { path: "inventory/products", element: <ProductsPage /> },
  { path: "inventory/purchases", element: <PurchasesPage /> },
  { path: "inventory/raw-materials", element: <RawMaterialsPage /> },
  { path: "inventory/reports", element: <ReportsPage /> },
  { path: "inventory/stock", element: <StockPage /> },
  { path: "inventory/transfers", element: <TransfersPage /> },
  { path: "inventory/units", element: <UnitsPage /> },
  { path: "inventory/vendors", element: <VendorsPage /> },
  { path: "inventory/wastage", element: <WastagePage /> },
  { path: "sub-outlets", element: <SubOutletsPage /> },
];
