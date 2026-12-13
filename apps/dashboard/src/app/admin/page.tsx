import { useState, useTransition } from "react";
import { ConfirmProvider, useConfirm } from "@ui/confirm-dialog";
import { notify } from "@ui/toast";
import { DataTable, StatCard, Td, Th } from "@/components/shared/page-parts";
import { setOutletStatus } from "./actions";
import { LayoutDashboard, ShieldCheck, Store, Users } from "lucide-react";
import Link from "@outlett/api-client/router";

import { Badge } from "@ui/badge";
import { Button } from "@ui/button";
import { AdminHeader } from "./admin-header";
import { Tooltip } from "@ui/tooltip";
import { Card, CardContent } from "@ui/card";

import { ListToolbar, Pagination, SortTh, type ListCtx } from "@/components/shared/list-controls";
import { matchesSearch, paginate, sortRows, type ListSpec } from "@core/lib/list-params";

import { AdminForms } from "./admin-forms";

import { DashboardData } from "@/lib/dashboard-data";
import type { AdminData } from "@outlett/types/dashboard/admin";

const adminSpec = {
  sorts: ["name", "code", "status"],
  defaultSort: "name",
  filters: { status: ["ACTIVE", "SUSPENDED", "DISABLED"] },
} as const satisfies ListSpec;

export default function AdminPage() {
  return <ConfirmProvider><DashboardData<AdminData> path="admin">{(payload) => <View payload={payload} />}</DashboardData></ConfirmProvider>;
}

function View({ payload }: { payload: AdminData }) {
  const { data, state, session } = payload;

  const filtered = data.outlets.filter((o) => (!state.filters.status || o.status === state.filters.status) && matchesSearch(state.q, o.name, o.outletCode, o.slug));
  const sorted = sortRows(filtered, { name: (o) => o.name, code: (o) => o.outletCode, status: (o) => o.status }, state.sort, state.dir);
  const page = paginate(sorted, state.page, state.size);
  const list: ListCtx = { state, spec: adminSpec };
  return (
    <main className="min-h-screen bg-secondary/30">
      <AdminHeader user={session.user} />
      <div className="mx-auto max-w-7xl space-y-6 p-5 lg:p-8">
        <div className="grid gap-4 sm:grid-cols-3">
          <StatCard label="Outlets" value={String(data.outlets.length)} icon={Store} />
          <StatCard label="Users" value={String(data.userCount)} icon={Users} />
          <StatCard label="Memberships" value={String(data.membershipCount)} icon={ShieldCheck} />
        </div>
        <AdminForms outlets={data.outlets.filter((outlet) => outlet.status === "ACTIVE")} />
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
                <SortTh list={list} column="code">Outlet ID</SortTh>
                <SortTh list={list} column="status">Status</SortTh>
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
        {active ? <>
          <Tooltip content="Open dashboard"><Button asChild variant="ghost" size="icon"><Link href={`/outlet/${outlet.slug}`} aria-label={`Open ${outlet.name} dashboard`}><LayoutDashboard /></Link></Button></Tooltip>
          <Button variant="outline" size="sm" disabled={pending} onClick={() => void changeStatus("SUSPENDED", "Suspend")}>Suspend</Button>
        </> : <Button variant="outline" size="sm" disabled={pending} onClick={() => void changeStatus("ACTIVE", "Reactivate")}>Reactivate</Button>}
        {outlet.status !== "DISABLED" && <Button variant="outline" size="sm" disabled={pending} onClick={() => void changeStatus("DISABLED", "Disable")}>Disable</Button>}
      </div>
      {error && <p role="alert" className="mt-1 text-xs text-red-600">{error}</p>}
    </Td>
  </tr>;
}
