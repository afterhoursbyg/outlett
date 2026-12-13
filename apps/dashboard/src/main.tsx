import { DashboardSkeleton } from "@/components/app/loading";
import { StrictMode, Suspense, lazy, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes, useLocation, useParams } from "react-router";
import { TooltipProvider } from "@ui/tooltip";
import { Toaster } from "@ui/toast";
import { OfflineBanner, ServiceWorker } from "@/components/app/pwa";
import OutletLayout from "./app/outlet/[outletSlug]/layout";
import "./app/globals.css";
const GuestMenuPage = lazy(() => import("./app/dine-in/page"));
const ProfilePage = lazy(() => import("./app/account/profile/page"));
const AdminPage = lazy(() => import("./app/admin/page"));
const BillerAppPage = lazy(() => import("./app/outlet/[outletSlug]/biller-app/page"));
const CategoriesPage = lazy(() => import("./app/outlet/[outletSlug]/inventory/categories/page"));
const ClosingPage = lazy(() => import("./app/outlet/[outletSlug]/inventory/closing/page"));
const InventoryPage = lazy(() => import("./app/outlet/[outletSlug]/inventory/page"));
const ProductsPage = lazy(() => import("./app/outlet/[outletSlug]/inventory/products/page"));
const PurchasesPage = lazy(() => import("./app/outlet/[outletSlug]/inventory/purchases/page"));
const RawMaterialsPage = lazy(() => import("./app/outlet/[outletSlug]/inventory/raw-materials/page"));
const RecipesPage = lazy(() => import("./app/outlet/[outletSlug]/inventory/recipes/page"));
const ReportsPage = lazy(() => import("./app/outlet/[outletSlug]/inventory/reports/page"));
const StockPage = lazy(() => import("./app/outlet/[outletSlug]/inventory/stock/page"));
const TransfersPage = lazy(() => import("./app/outlet/[outletSlug]/inventory/transfers/page"));
const UnitsPage = lazy(() => import("./app/outlet/[outletSlug]/inventory/units/page"));
const VendorsPage = lazy(() => import("./app/outlet/[outletSlug]/inventory/vendors/page"));
const WastagePage = lazy(() => import("./app/outlet/[outletSlug]/inventory/wastage/page"));
const MenuCategoriesPage = lazy(() => import("./app/outlet/[outletSlug]/menu/categories/page"));
const MenuItemsPage = lazy(() => import("./app/outlet/[outletSlug]/menu/items/page"));
const MenuIndex = lazy(() => import("./app/outlet/[outletSlug]/menu/page"));
const MySalaryPage = lazy(() => import("./app/outlet/[outletSlug]/my-salary/page"));
const OutletDashboardPage = lazy(() => import("./app/outlet/[outletSlug]/page"));
const OutletProfilePage = lazy(() => import("./app/outlet/[outletSlug]/profile/page"));
const ReportPage = lazy(() => import("./app/outlet/[outletSlug]/reports/all/[report]/page"));
const OtherReportsPage = lazy(() => import("./app/outlet/[outletSlug]/reports/all/page"));
const DayEndPage = lazy(() => import("./app/outlet/[outletSlug]/reports/day-end/page"));
const SalariesPage = lazy(() => import("./app/outlet/[outletSlug]/salaries/page"));
const SalesPage = lazy(() => import("./app/outlet/[outletSlug]/sales/page"));
const SubOutletsPage = lazy(() => import("./app/outlet/[outletSlug]/sub-outlets/page"));
const TeamPage = lazy(() => import("./app/outlet/[outletSlug]/team/page"));
const HomePage = lazy(() => import("./app/page"));
const SignInPage = lazy(() => import("./app/sign-in/page"));

const client = new QueryClient({ defaultOptions: { queries: { staleTime: 10_000 } } });

function LegacyOutlet() {
  const { "*" : rest } = useParams();
  const { search, hash } = useLocation();
  return <Navigate replace to={`/outlet/${rest ?? ""}${search}${hash}`} />;
}

function OutletRedirect({ section }: { section: string }) {
  const { outletSlug, "*" : rest } = useParams();
  const { search, hash } = useLocation();
  return <Navigate replace to={`/outlet/${outletSlug}/${section}${rest ? `/${rest}` : ""}${search}${hash}`} />;
}

function App() {
  useEffect(() => {
    const refresh = () => { void client.invalidateQueries({ queryKey: ["dashboard"] }); };
    window.addEventListener("outlett:changed", refresh);
    return () => window.removeEventListener("outlett:changed", refresh);
  }, []);
  return <QueryClientProvider client={client}><TooltipProvider><OfflineBanner /><BrowserRouter><Suspense fallback={<DashboardSkeleton shell />}><Routes>
    <Route path="account/profile" element={<ProfilePage />} />
    <Route path="admin" element={<AdminPage />} />
    <Route index element={<HomePage />} />
    <Route path="dine-in/:tableId" element={<GuestMenuPage />} />
    <Route path="sign-in" element={<SignInPage />} />
    <Route path="o/*" element={<LegacyOutlet />} />
    <Route path="outlet/:outletSlug" element={<OutletLayout />}>
      <Route path="reports" element={<OutletRedirect section="reports/day-end" />} />
      <Route path="inventory/items" element={<OutletRedirect section="inventory/raw-materials" />} />
      <Route path="inventory/suppliers/*" element={<OutletRedirect section="inventory/vendors" />} />
      <Route path="biller-app" element={<BillerAppPage />} />
      <Route path="inventory/categories" element={<CategoriesPage />} />
      <Route path="inventory/closing" element={<ClosingPage />} />
      <Route path="inventory" element={<InventoryPage />} />
      <Route path="inventory/products" element={<ProductsPage />} />
      <Route path="inventory/purchases" element={<PurchasesPage />} />
      <Route path="inventory/raw-materials" element={<RawMaterialsPage />} />
      <Route path="inventory/recipes" element={<RecipesPage />} />
      <Route path="inventory/reports" element={<ReportsPage />} />
      <Route path="inventory/stock" element={<StockPage />} />
      <Route path="inventory/transfers" element={<TransfersPage />} />
      <Route path="inventory/units" element={<UnitsPage />} />
      <Route path="inventory/vendors" element={<VendorsPage />} />
      <Route path="inventory/wastage" element={<WastagePage />} />
      <Route path="menu/categories" element={<MenuCategoriesPage />} />
      <Route path="menu/items" element={<MenuItemsPage />} />
      <Route path="menu" element={<MenuIndex />} />
      <Route path="my-salary" element={<MySalaryPage />} />
      <Route index element={<OutletDashboardPage />} />
      <Route path="profile" element={<OutletProfilePage />} />
      <Route path="reports/all/:report" element={<ReportPage />} />
      <Route path="reports/all" element={<OtherReportsPage />} />
      <Route path="reports/day-end" element={<DayEndPage />} />
      <Route path="salaries" element={<SalariesPage />} />
      <Route path="sales" element={<SalesPage />} />
      <Route path="sub-outlets" element={<SubOutletsPage />} />
      <Route path="team" element={<TeamPage />} />
    </Route>
    <Route path="*" element={<p className="p-6">Page not found.</p>} />
  </Routes></Suspense></BrowserRouter><Toaster /></TooltipProvider><ServiceWorker /></QueryClientProvider>;
}

createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);
