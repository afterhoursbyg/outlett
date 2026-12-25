import { UtensilsCrossed } from "lucide-react";

import { MenuItemsView } from "@/features/menu/menu";
import { EmptyState, PageHeader } from "@/shared/ui/page-parts";
import { Card, CardContent } from "@ui/card";
import { can } from "@outlett/auth/permissions";

import { useParams } from "react-router";
import { DashboardData } from "@/shared/api/dashboard-data";
import type { MenuItemsData } from "@outlett/types/dashboard/outlet/menu-items";

export default function MenuItemsPage() {
  const { outletSlug } = useParams();
  return <DashboardData<MenuItemsData> path={`outlet/${encodeURIComponent(outletSlug!)}/menu/items`}>{(payload) => <View payload={payload} />}</DashboardData>;
}

function View({ payload }: { payload: MenuItemsData }) {
  if (payload.view === "restricted") {
    const { subOutlet } = payload;
    return (
      <>
        <PageHeader title="Menu items" />
        <Card><CardContent className="p-5"><EmptyState icon={UtensilsCrossed} title={`${subOutlet.name} has no menu`} description="Each sub-outlet keeps its own menu. Switch to a sub-outlet from the location picker in the sidebar." /></CardContent></Card>
      </>
    );
  }
  const { ctx, access, outletSlug, rows, categories, variants, taxes, tables, qr, subOutlet } = payload;
  const canWrite = !ctx.isPlatformAdmin && can(access.role, "item:write");
  return <MenuItemsView outletSlug={outletSlug} rows={rows} categories={categories} variants={variants} taxes={taxes} tables={tables} qrEnabled={qr} canManageQr={subOutlet.dineInEnabled && canWrite && (access.role === "OWNER" || access.role === "MANAGER")} canWrite={canWrite} showCost={can(access.role, "stock:cost")} />;
}
