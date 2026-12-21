import { UtensilsCrossed } from "lucide-react";

import { MenuCategoriesView } from "@/features/menu/menu";
import { EmptyState, PageHeader } from "@/shared/ui/page-parts";
import { Card, CardContent } from "@ui/card";
import { can } from "@outlett/auth/permissions";

import { useParams } from "react-router";
import { DashboardData } from "@/shared/api/dashboard-data";
import type { MenuCategoriesData } from "@outlett/types/dashboard/outlet/menu-categories";

export default function MenuCategoriesPage() {
  const { outletSlug } = useParams();
  return <DashboardData<MenuCategoriesData> path={`outlet/${encodeURIComponent(outletSlug!)}/menu/categories`}>{(payload) => <View payload={payload} />}</DashboardData>;
}

function View({ payload }: { payload: MenuCategoriesData }) {
  if (payload.view === "restricted") {
    const { subOutlet } = payload;
    return (
      <>
        <PageHeader title="Menu categories" />
        <Card><CardContent className="p-5"><EmptyState icon={UtensilsCrossed} title={`${subOutlet.name} has no menu`} description="Each sub-outlet keeps its own menu. Switch to a sub-outlet from the location picker in the sidebar." /></CardContent></Card>
      </>
    );
  }
  const { subOutlet, outletSlug, categories, ctx, access } = payload;
  return (
    <>
      <PageHeader title="Menu categories" description={`How ${subOutlet.name}'s menu is grouped.`} />
      <MenuCategoriesView outletSlug={outletSlug} subOutletId={payload.subOutlet.id} subOutletName={payload.subOutlet.name} categories={categories} canWrite={!ctx.isPlatformAdmin && can(access.role, "item:write")} />
    </>
  );
}
