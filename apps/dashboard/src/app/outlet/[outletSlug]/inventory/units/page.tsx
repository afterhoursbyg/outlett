import { UnitManager } from "@/components/inventory/catalog";
import { PageHeader } from "@/components/shared/page-parts";
import { can } from "@outlett/auth/permissions";

import { useParams } from "react-router";
import { DashboardData } from "@/lib/dashboard-data";
import type { UnitsData } from "@outlett/types/dashboard/outlet/inventory-units";

export default function UnitsPage() {
  const { outletSlug } = useParams();
  return <DashboardData<UnitsData> path={`outlet/${encodeURIComponent(outletSlug!)}/inventory/units`}>{(payload) => <View payload={payload} />}</DashboardData>;
}

function View({ payload }: { payload: UnitsData }) {
  const { ctx, access, outletSlug, units } = payload;
  const canWrite = !ctx.isPlatformAdmin && can(access.role, "item:write");

  return (
    <>
      <PageHeader title="Units" description={`The units you buy and count in, shared by every sub-outlet. Each item uses one of these as its base unit, and all its stock, purchases and wastage are recorded in it.`} />
      <div><UnitManager outletSlug={outletSlug} units={units} canWrite={canWrite} /></div>
    </>
  );
}
