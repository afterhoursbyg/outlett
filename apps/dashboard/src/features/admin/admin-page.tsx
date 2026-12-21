import { RecordLogsButton } from "@/shared/ui/record-logs";
import { useState, useTransition } from "react";
import { ConfirmProvider, useConfirm } from "@ui/confirm-dialog";
import { notify } from "@ui/toast";
import { DataTable, StatCard, Td, Th } from "@/shared/ui/page-parts";
import { setOutletStatus } from "./api";
import { Ban, CirclePause, LayoutDashboard, Store, Users } from "lucide-react";
import Link, { useSearchParams } from "@outlett/api-client/router";

import { Badge } from "@ui/badge";
import { Button } from "@ui/button";
import { AdminHeader } from "@/shared/ui/admin-header";
import { Tooltip } from "@ui/tooltip";
import { Card, CardContent } from "@ui/card";

import { ListToolbar, Pagination, SortTh, type ListCtx } from "@/shared/ui/list-controls";
import { matchesSearch, paginate, parseList, sortRows, type ListSpec } from "@core/lib/list-params";

import { CreateOutletForm } from "./admin-forms";

import { DashboardData } from "@/shared/api/dashboard-data";
import type { AdminData } from "@outlett/types/dashboard/admin";

const adminSpec = {
  sorts: ["name"],
  defaultSort: "name",
  filters: { status: ["ACTIVE", "SUSPENDED", "DISABLED"] },
} as const satisfies ListSpec;

export default function AdminPage() {
  return <ConfirmProvider><DashboardData<AdminData> path="admin" includeSearch={false}>{(payload) => <View payload={payload} />}</DashboardData></ConfirmProvider>;
}

function View({ payload }: { payload: AdminData }) {
  const { data, session } = payload;
  const params = useSearchParams();
  const state = parseList(Object.fromEntries(params), adminSpec);

  const filtered = data.outlets.filter((o) => (!state.filters.status || o.status === state.filters.status) && matchesSearch(state.q, o.name, o.outletCode, o.slug));
  const sorted = sortRows(filtered, { name: (o) => o.name }, state.sort, state.dir);
  const page = paginate(sorted, state.page, state.size);
  const list: ListCtx = { state, spec: adminSpec };
  return (
    <main className="min-h-screen bg-secondary/30">
      <AdminHeader user={session.user} />
      <div className="mx-auto max-w-7xl space-y-6 p-5 lg:p-8">
        <div className="grid gap-4 sm:grid-cols-2">
          <StatCard label="Outlets" value={String(data.outlets.length)} icon={Store} />
          <StatCard label="Users" value={String(data.userCount)} icon={Users} />
        </div>
        <CreateOutletForm />
        <Card>
          <CardContent className="space-y-4 p-5">
            <h2 className="font-semibold">Outlets</h2>
            <ListToolbar list={list} placeholder="Search outlet name or ID" chips={[{
              key: "status",
              options: [
                { value: "", label: "All" },
                { value: "ACTIVE", label: "Active" },
                { value: "SUSPENDED", label: "Suspended" },
                { value: "DISABLED", label: "Disabled" },
              ],
            }]} />
            <DataTable>
              <thead><tr>
                <SortTh list={list} column="name">Outlet</SortTh>
                <Th>Outlet ID</Th>
                <Th>Status</Th>
                <Th className="text-right">Actions</Th>
              </tr></thead>
              <tbody>
                {page.rows.length === 0 ? (
                  <tr><Td colSpan={4} className="py-8 text-center text-muted-foreground">
                    {data.outlets.length === 0 ? "No outlets yet. Create the first outlet above." : "No outlets match."}
                  </Td></tr>
                ) : page.rows.map((outlet) => <OutletRow key={outlet.id} outlet={outlet} />)}
              </tbody>
            </DataTable>
            <Pagination list={list} page={page} noun="outlets" />
          </CardContent>
        </Card>
      </div>
    </main>
  );
}

type Outlet = AdminData["data"]["outlets"][number];

function OutletRow({ outlet }: { outlet: Outlet }) {
  const confirm = useConfirm();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const active = outlet.status === "ACTIVE";

  async function changeStatus(status: Outlet["status"], label: string) {
    if (status !== "ACTIVE" && !(await confirm({
      title: `${label} ${outlet.name}?`,
      description: "Users will lose access to this outlet until it is reactivated. Its records will be kept.",
      actionLabel: label,
      destructive: true,
    }))) return;
    setError("");
    startTransition(async () => {
      try {
        const result = await setOutletStatus(outlet.id, status);
        if (result.ok) notify(result.message);
        else setError(result.message);
      } catch (error) {
        setError(error instanceof Error ? error.message : "Could not update the outlet.");
      }
    });
  }

  return <tr>
    <Td className="font-medium">{outlet.name}</Td>
    <Td>{outlet.outletCode}</Td>
    <Td><Badge variant={active ? "success" : "warning"}>{outlet.status}</Badge></Td>
    <Td className="text-right">
      <div className="flex items-center justify-end gap-2">
        <RecordLogsButton outletSlug={outlet.slug} kind="outlet" id={outlet.id} name={outlet.name} />
        {active ? <>
          <Tooltip content="Open dashboard"><Button asChild variant="ghost" size="icon"><Link href={`/outlet/${outlet.slug}`} aria-label={`Open ${outlet.name} dashboard`}><LayoutDashboard /></Link></Button></Tooltip>
          <Tooltip content="Suspend"><Button variant="ghost" size="icon" aria-label={`Suspend ${outlet.name}`} disabled={pending} onClick={() => void changeStatus("SUSPENDED", "Suspend")}><CirclePause /></Button></Tooltip>
        </> : <Button variant="outline" size="sm" disabled={pending} onClick={() => void changeStatus("ACTIVE", "Reactivate")}>Reactivate</Button>}
        {outlet.status !== "DISABLED" && <Tooltip content="Disable"><Button variant="ghost" size="icon" aria-label={`Disable ${outlet.name}`} disabled={pending} onClick={() => void changeStatus("DISABLED", "Disable")}><Ban /></Button></Tooltip>}
      </div>
      {error && <p role="alert" className="mt-1 text-xs text-red-600">{error}</p>}
    </Td>
  </tr>;
}
