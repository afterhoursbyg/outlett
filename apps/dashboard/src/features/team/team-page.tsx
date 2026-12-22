import { FormSelect } from "@ui/form-field";
import Link from "@outlett/api-client/router";

import { hrefFor, ListToolbar, Pagination, SortTh, type ListCtx } from "@/shared/ui/list-controls";
import { DataTable, PageHeader, Td, Th } from "@/shared/ui/page-parts";
import { Card, CardContent } from "@ui/card";

import { matchesSearch, paginate, parseList, sortRows, type ListSpec } from "@core/lib/list-params";
import { roleLabel } from "@outlett/auth/permissions";

import { TeamRow } from "./staff-actions";
import { TeamForm } from "./team-form";
import { useNavigate, useParams, useSearchParams } from "react-router";
import { DashboardData } from "@/shared/api/dashboard-data";
import type { TeamData } from "@outlett/types/dashboard/outlet/team";

const teamSpec = {
  sorts: ["name"],
  defaultSort: "name",
  filters: { role: ["OWNER", "MANAGER", "INVENTORY_MANAGER", "ACCOUNTANT", "BILLER", "WAITER", "STAFF"] },
} as const satisfies ListSpec;

export default function TeamPage() {
  const { outletSlug } = useParams();
  return <DashboardData<TeamData> includeSearch={false} path={`outlet/${encodeURIComponent(outletSlug!)}/team`}>{(payload) => <View payload={payload} />}</DashboardData>;
}

function View({ payload }: { payload: TeamData }) {
  const { locations, members, access, outletSlug, subOutlet } = payload;
  const [search] = useSearchParams();
  const navigate = useNavigate();
  const spec = { ...teamSpec, filters: { ...teamSpec.filters, location: ["outlet-wide", ...locations.map((location) => location.id)] } };
  const state = parseList(Object.fromEntries(search), spec);
  const location = state.filters.location;
  const filtered = members.filter((member) =>
    (!location || (location === "outlet-wide" ? !member.subOutletId : member.subOutletId === location))
    && (!state.filters.role || member.role === state.filters.role)
    && matchesSearch(state.q, member.name, member.username ?? "", member.email ?? "", roleLabel(member.role), member.subOutletName ?? ""),
  );
  const sorted = sortRows(filtered, { name: (m) => m.name }, state.sort, state.dir);
  const page = paginate(sorted, state.page, state.size);
  const list: ListCtx = { state, spec };
  const canManage = access.role === "OWNER";
  const cols = canManage ? 6 : 5;
  const roles = [...new Set(members.map((m) => m.role))];
  return (
    <>
      <PageHeader title="Team" description="View and manage team members across this outlet." />
      <div className="space-y-6">
        {access.role === "OWNER" && <TeamForm outletSlug={outletSlug} subOutlets={locations} selectedSubOutletId={subOutlet.outletStock ? undefined : subOutlet.id} />}
        <Card>
          <CardContent className="p-5">
            <ListToolbar list={list} placeholder="Search name, username, email or role" chips={[
              { key: "role", title: "Role", options: [{ value: "", label: "All roles" }, ...roles.map((r) => ({ value: r, label: roleLabel(r), count: members.filter((m) => m.role === r).length }))] },
            ]}>
              <FormSelect
                aria-label="Filter by sub-outlet"
                className="h-9 rounded-lg border border-input bg-background px-3 text-sm shadow-xs focus-visible:outline-2 focus-visible:outline-ring"
                value={location ?? ""}
                onChange={(event) => void navigate(hrefFor(list, { location: event.target.value }), { preventScrollReset: true })}
              >
                <option value="">All sub-outlets</option>
                {locations.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
                <option value="outlet-wide">Outlet-wide or unassigned</option>
              </FormSelect>
            </ListToolbar>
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
                    canManage={canManage && member.role !== "OWNER" && !member.platformAdmin}
                    member={{ id: member.id, name: member.name, username: member.username, email: member.email, role: member.role, roleLabel: roleLabel(member.role), subOutletId: member.subOutletId, subOutletName: member.subOutletName, locked: member.userStatus === "LOCKED"}}
                    // Opened by a link with ?edit=<id>.
                    defaultOpen={search.get("edit") === member.id}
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
