import { DiningTableIcon } from "@ui/dining-table-icon";
import { useParams } from "react-router";

import { DashboardData } from "@/shared/api/dashboard-data";
import { EmptyState, PageHeader } from "@/shared/ui/page-parts";
import type { MenuTablesData } from "@outlett/types/dashboard/outlet/menu-tables";
import { Card, CardContent } from "@ui/card";
import { TablesManager } from "./tables";

export default function MenuTablesPage() {
  const { outletSlug } = useParams();
  return (
    <DashboardData<MenuTablesData> path={`outlet/${encodeURIComponent(outletSlug!)}/menu/tables`}>
      {(data) => (
        <>
          <PageHeader title="Tables" description={data.view === "main" ? `Manage dining areas and tables for ${data.subOutlet.name}.` : undefined} />
          <Card>
            <CardContent className="p-5">
              {data.view === "restricted" ? (
                <EmptyState icon={DiningTableIcon} title={`${data.subOutlet.name} has no tables`} description={data.subOutlet.outletStock ? "Switch to a sub-outlet from the location picker to manage its tables." : "Turn on Dine-in in the sub-outlet settings to manage tables."} />
              ) : <TablesManager outletSlug={data.outletSlug} tables={data.tables} canWrite={data.canWrite} />}
            </CardContent>
          </Card>
        </>
      )}
    </DashboardData>
  );
}
