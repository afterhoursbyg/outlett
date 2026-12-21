import { QueryForm } from "@/shared/ui/query-form";
import { ArrowLeft } from "lucide-react";

import Link from "@outlett/api-client/router";

import { ReportTable, ReportsTabs } from "@/features/reports/reports";
import { PageHeader } from "@/shared/ui/page-parts";
import { todayIST } from "@core/lib/format";

import { Button } from "@ui/button";
import { Input } from "@ui/input";
import { useParams } from "react-router";
import { DashboardData } from "@/shared/api/dashboard-data";
import type { ReportData } from "@outlett/types/dashboard/outlet/reports-all-report";

export default function ReportPage() {
  const { outletSlug, report } = useParams();
  return <DashboardData<ReportData> path={`outlet/${encodeURIComponent(outletSlug!)}/reports/all/${encodeURIComponent(report!)}`}>{(payload) => <View payload={payload} />}</DashboardData>;
}

function View({ payload }: { payload: ReportData }) {
  const { report, subOutlet, outletSlug, result } = payload;
  const today = todayIST();

  return (
    <>
      <PageHeader title={report.title} description={`${report.description} ${report.scope === "outlet" ? "Covers every sub-outlet." : `Showing ${subOutlet.name}.`}`}
        actions={<Button asChild variant="outline"><Link href={`/outlet/${outletSlug}/reports/all`}><ArrowLeft />All reports</Link></Button>} />
      <ReportsTabs outletSlug={outletSlug} />
      {/* A plain form: the dates travel in the address, so a report can be bookmarked or shared. */}
      <QueryForm className="mb-4 flex flex-wrap items-end gap-3 rounded-xl border bg-card p-3">
        <label className="text-xs font-medium text-muted-foreground">From<Input type="date" name="from" defaultValue={result.from} max={today} className="mt-1 w-40" /></label>
        <label className="text-xs font-medium text-muted-foreground">To<Input type="date" name="to" defaultValue={result.to} max={today} className="mt-1 w-40" /></label>
        <Button type="submit">Show</Button>
      </QueryForm>
      <ReportTable key={`${result.from}:${result.to}`} report={report} rows={result.rows} from={result.from} to={result.to} truncated={result.truncated} />
    </>
  );
}
