import { ReportCatalog, ReportsTabs } from "@/components/reports/reports";
import { PageHeader } from "@/components/shared/page-parts";

import { useParams } from "react-router";
import { DashboardData } from "@/lib/dashboard-data";
import type { OtherReportsData } from "@outlett/types/dashboard/outlet/reports-all";

export default function OtherReportsPage() {
  const { outletSlug } = useParams();
  return <DashboardData<OtherReportsData> path={`outlet/${encodeURIComponent(outletSlug!)}/reports/all`}>{(payload) => <View payload={payload} />}</DashboardData>;
}

function View({ payload }: { payload: OtherReportsData }) {
  const { outletSlug } = payload;
  return (
    <>
      <PageHeader title="Reports" description="Billing reports from the biller app. Pick a report, then choose the dates." />
      <ReportsTabs outletSlug={outletSlug} />
      <ReportCatalog outletSlug={outletSlug} />
    </>
  );
}
