import Link from "@outlett/api-client/router";

import { ListToolbar, Pagination, SortTh, type ListCtx } from "@/components/shared/list-controls";
import { DataTable, PageHeader, Td, Th } from "@/components/shared/page-parts";
import { Card, CardContent } from "@ui/card";

import { matchesSearch, paginate, parseList, sortRows, type ListSpec } from "@core/lib/list-params";
import { isSubOutletRole, roleLabel } from "@outlett/auth/permissions";

import { TeamRow } from "./staff-actions";
import { TeamForm } from "./team-form";
import { useParams } from "react-router";
import { DashboardData } from "@/lib/dashboard-data";
import type { TeamData } from "@outlett/types/dashboard/outlet/team";

const teamSpec = {
  sorts: ["name"],
  defaultSort: "name",
  filters: { role: ["OWNER", "MANAGER", "INVENTORY_MANAGER", "ACCOUNTANT", "BILLER", "WAITER", "STAFF"] },
} as const satisfies ListSpec;

export default function TeamPage() {
  const { outletSlug } = useParams();
  return <DashboardData<TeamData> path={`outlet/${encodeURIComponent(outletSlug!)}/team`}>{(payload) => <View payload={payload} />}</DashboardData>;
}

function View({ payload }: { payload: TeamData }) {
  const { locations, sp, members, access, outletSlug } = payload;
  // "Works in" filter: one chip per sub-outlet, plus everyone who sees all sub-outlets.
  const spec = { ...teamSpec, filters: { ...teamSpec.filters, location: ["all", ...locations.map((l) => l.id)] } } satisfies ListSpec;
  const state = parseList(sp, spec);
  const inLocation = (m: (typeof members)[number]) => !state.filters.location || (state.filters.location === "all" ? !isSubOutletRole(m.role) : m.subOutletId === state.filters.location);
  const filtered = members.filter((m) => inLocation(m) && (!state.filters.role || m.role === state.filters.role) && matchesSearch(state.q, m.name, m.username ?? "", m.email, roleLabel(m.role), m.subOutletName ?? ""));
  const sorted = sortRows(filtered, { name: (m) => m.name }, state.sort, state.dir);
  const page = paginate(sorted, state.page, state.size);
  const list: ListCtx = { state, spec };
  const canManage = access.role === "OWNER";
  const cols = canManage ? 6 : 5;
  const roles = [...new Set(members.map((m) => m.role))];
  return (
    <>
      <PageHeader title="Team" description="Owners add staff and choose their role. What billers and waiters may do in the billing app is set in Biller app. Usernames are isolated to this outlet." />
      <div className="space-y-6">
        {access.role === "OWNER" && <TeamForm outletSlug={outletSlug} subOutlets={locations} />}
        <Card>
          <CardContent className="p-5">
            <ListToolbar list={list} placeholder="Search name, username, email or role" chips={[
              { key: "role", title: "Role", options: [{ value: "", label: "All roles" }, ...roles.map((r) => ({ value: r, label: roleLabel(r), count: members.filter((m) => m.role === r).length }))] },
              { key: "location", title: "Works in", options: [{ value: "", label: "Anywhere" }, { value: "all", label: "All sub-outlets", count: members.filter((m) => !isSubOutletRole(m.role)).length }, ...locations.map((l) => ({ value: l.id, label: l.name, count: members.filter((m) => m.subOutletId === l.id).length }))] },
            ]} />
            <DataTable>
              <thead>
                <tr>
                  <SortTh list={list} column="name">Name</SortTh>
                  <Th>Username</Th>
                  <Th>Email</Th>
                  <Th>Role</Th>
                  <Th>Works in</Th>
                  {canManage && <Th className="text-right">Actions</Th>}
                </tr>
              </thead>
              <tbody>
                {page.rows.length === 0 && <tr><Td colSpan={cols} className="py-10 text-center text-muted-foreground">No team members match. <Link className="underline" href="?">Clear filters</Link></Td></tr>}
                {page.rows.map((member) => (
                  <TeamRow
                    key={member.id}
                    outletSlug={outletSlug}
                    cols={cols}
                    showActions={canManage}
                    locations={locations}
                    // Owners manage everyone except other owners.
                    canManage={canManage && member.role !== "OWNER"}
                    member={{ id: member.id, name: member.name, username: member.username, email: member.email, role: member.role, roleLabel: roleLabel(member.role), subOutletId: member.subOutletId, subOutletName: member.subOutletName, locked: member.userStatus === "LOCKED"}}
                    // Opened by a link with ?edit=<id>.
                    defaultOpen={sp.edit === member.id}
                  />
                ))}
              </tbody>
            </DataTable>
            <Pagination list={list} page={page} noun="team members" />
          </CardContent>
        </Card>
      </div>
    </>
  );
}
