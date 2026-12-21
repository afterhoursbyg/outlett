import { PageHeader } from "@/shared/ui/page-parts";
import { SubOutletManager } from "@/features/inventory/sub-outlets";

import { useParams } from "react-router";
import { DashboardData } from "@/shared/api/dashboard-data";
import type { SubOutletsData } from "@outlett/types/dashboard/outlet/sub-outlets";

export default function SubOutletsPage() {
  const { outletSlug } = useParams();
  return <DashboardData<SubOutletsData> path={`outlet/${encodeURIComponent(outletSlug!)}/sub-outlets`}>{(payload) => <View payload={payload} />}</DashboardData>;
}

function View({ payload }: { payload: SubOutletsData }) {
  const { access, outletSlug, rows } = payload;

  return (
    <>
      <PageHeader title="Sub-outlets" description={`Areas inside ${access.outletName}, like a food court and a sweets counter. Switch between them from the sidebar.`} />
      <div><SubOutletManager outletSlug={outletSlug} rows={rows} /></div>
    </>
  );
}
