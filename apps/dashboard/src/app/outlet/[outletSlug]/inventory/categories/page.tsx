import { CategoryManager } from "@/components/inventory/catalog";
import { PageHeader } from "@/components/shared/page-parts";
import { can } from "@outlett/auth/permissions";

import { useParams } from "react-router";
import { DashboardData } from "@/lib/dashboard-data";
import type { CategoriesData } from "@outlett/types/dashboard/outlet/inventory-categories";

export default function CategoriesPage() {
  const { outletSlug } = useParams();
  return <DashboardData<CategoriesData> path={`outlet/${encodeURIComponent(outletSlug!)}/inventory/categories`}>{(payload) => <View payload={payload} />}</DashboardData>;
}

function View({ payload }: { payload: CategoriesData }) {
  const { ctx, access, outletSlug, categories } = payload;
  const canWrite = !ctx.isPlatformAdmin && can(access.role, "item:write");

  return (
    <>
      <PageHeader title="Categories" description="Add, rename or remove item categories. They are shared by every sub-outlet." />
      <div><CategoryManager outletSlug={outletSlug} categories={categories} canWrite={canWrite} /></div>
    </>
  );
}
