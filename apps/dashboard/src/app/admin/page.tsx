import { LayoutDashboard, ShieldCheck, Store, Users } from "lucide-react";
import Link from "@outlett/api-client/router";

import { Badge } from "@ui/badge";
import { Button } from "@ui/button";
import { RefreshButton } from "@/components/app/pwa";
import { Tooltip } from "@ui/tooltip";
import { Card, CardContent } from "@ui/card";

import { ListToolbar, Pagination, type ListCtx } from "@/components/shared/list-controls";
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
  
  return <DashboardData<AdminData> path={"admin"}>{(payload) => <View payload={payload} />}</DashboardData>;
}

function View({ payload }: { payload: AdminData }) {
  const { data, state, session } = payload;

  const filtered = data.outlets.filter((o) => (!state.filters.status || o.status === state.filters.status) && matchesSearch(state.q, o.name, o.outletCode, o.slug));
  const sorted = sortRows(filtered, { name: (o) => o.name, code: (o) => o.outletCode, status: (o) => o.status }, state.sort, state.dir);
  const page = paginate(sorted, state.page, state.size);
  const list: ListCtx = { state, spec: adminSpec };
  return <main className="min-h-screen bg-secondary/30"><header className="border-b bg-background"><div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4"><div className="flex items-center gap-3"><div className="flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground"><ShieldCheck className="size-5" /></div><div><h1 className="font-semibold">Platform administration</h1><p className="text-sm text-muted-foreground">Signed in as {session.user.email}</p></div></div><div className="flex items-center gap-2"><RefreshButton /><Button asChild variant="outline"><a href="/account/profile">Profile</a></Button><Badge variant="secondary">Platform admin</Badge></div></div></header><div className="mx-auto max-w-7xl space-y-6 p-5 lg:p-8"><div className="grid gap-4 sm:grid-cols-3"><Card><CardContent className="flex items-center gap-4 p-5"><Store className="size-6 text-primary" /><div><p className="text-2xl font-semibold">{data.outlets.length}</p><p className="text-sm text-muted-foreground">Outlets</p></div></CardContent></Card><Card><CardContent className="flex items-center gap-4 p-5"><Users className="size-6 text-primary" /><div><p className="text-2xl font-semibold">{data.userCount}</p><p className="text-sm text-muted-foreground">Users</p></div></CardContent></Card><Card><CardContent className="flex items-center gap-4 p-5"><ShieldCheck className="size-6 text-primary" /><div><p className="text-2xl font-semibold">{data.membershipCount}</p><p className="text-sm text-muted-foreground">Memberships</p></div></CardContent></Card></div><AdminForms outlets={data.outlets} /><Card><CardContent className="p-5"><h2 className="font-semibold">Outlets</h2><div className="mt-4"><ListToolbar list={list} placeholder="Search outlet name or ID" chips={[{ key: "status", options: [{ value: "", label: "All" }, { value: "ACTIVE", label: "Active" }, { value: "SUSPENDED", label: "Suspended" }, { value: "DISABLED", label: "Disabled" }] }]} /></div><div className="divide-y">{data.outlets.length === 0 ? <p className="py-8 text-center text-sm text-muted-foreground">No outlets yet. Create the first outlet above.</p> : page.rows.length === 0 ? <p className="py-8 text-center text-sm text-muted-foreground">No outlets match.</p> : page.rows.map((outlet) => <div key={outlet.id} className="flex items-center justify-between py-3"><div><p className="font-medium">{outlet.name}</p><p className="text-sm text-muted-foreground">{outlet.outletCode}</p></div><div className="flex items-center gap-2"><Badge variant={outlet.status === "ACTIVE" ? "success" : "warning"}>{outlet.status}</Badge>{outlet.status === "ACTIVE" && <Tooltip content="Open dashboard"><Button asChild variant="ghost" size="icon" className="size-8 rounded-sm text-muted-foreground hover:text-foreground"><Link href={`/outlet/${outlet.slug}`} aria-label={`Open ${outlet.name} dashboard`}><LayoutDashboard /></Link></Button></Tooltip>}</div></div>)}</div><Pagination list={list} page={page} noun="outlets" /></CardContent></Card></div></main>;
}
