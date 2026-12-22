import { ExternalLink } from "lucide-react";

import { AddBillingStaff, BillingStaffDetails } from "@/features/billing/permission-settings";
import { DataTable, PageHeader, PageTabs, Td, Th } from "@/shared/ui/page-parts";

import { effectiveBillingPermissions, parseBillingPermissions, type BillingRole } from "@outlett/auth/billing-permissions";

import { Badge } from "@ui/badge";
import { Button } from "@ui/button";
import { Card, CardContent } from "@ui/card";
import { cn } from "@ui/utils";
import { Navigate, useParams, useSearchParams } from "react-router";
import { DashboardData } from "@/shared/api/dashboard-data";
import type { BillerAppData } from "@outlett/types/dashboard/outlet/biller-app";

const TABS = [
  { key: "billers", label: "Biller", role: "BILLER" },
  { key: "waiters", label: "Captain", role: "WAITER" },
] as const;

const billingUrl = import.meta.env.VITE_BILLING_URL?.trim() || (import.meta.env.DEV ? "http://localhost:3002" : "https://billing.outlett.in");
const captainUrl = import.meta.env.VITE_CAPTAIN_URL?.trim() || (import.meta.env.DEV ? "http://localhost:3003" : "https://captain.outlett.in");

function PeopleTable({ people, role, roleLabel, isOwner, outletSlug }: { people: BillerAppData["people"]; role: BillingRole; roleLabel: string; isOwner: boolean; outletSlug: string }) {
  return (
    <DataTable>
      <thead>
        <tr><Th>{roleLabel} name</Th><Th>Username</Th><Th>Works in</Th><Th>App access</Th><Th className="text-right">Action</Th></tr>
      </thead>
      <tbody>
        {people.length === 0 && <tr><Td colSpan={5} className="py-10 text-center text-muted-foreground">No {roleLabel.toLowerCase()} assignments yet.</Td></tr>}
        {people.map((p) => {
          const allowed = effectiveBillingPermissions(p.role, p.billingPermissions);
          return (
            <tr key={p.id}>
              <Td className="font-medium">{p.name}</Td>
              <Td className="font-mono text-xs text-muted-foreground">{p.username ?? "—"}</Td>
              <Td className={cn(!p.subOutletName && "text-amber-700")}>{p.subOutletName ?? "No sub-outlet"}</Td>
              <Td>{p.status === "ACTIVE"
                ? allowed.length > 0 && p.subOutletActive ? <Badge variant="success">Enabled</Badge> : <Badge variant="secondary">No access</Badge>
                : <Badge variant="destructive">{p.status === "LOCKED" ? "Locked" : "Disabled"}</Badge>}</Td>
              <Td className="text-right">
                <div className="flex justify-end gap-2"><BillingStaffDetails outletSlug={outletSlug} role={role} roleLabel={roleLabel} canEdit={isOwner} person={p} permissions={parseBillingPermissions(allowed)} /></div>
              </Td>
            </tr>
          );
        })}
      </tbody>
    </DataTable>
  );
}

export default function BillerAppPage() {
  const { outletSlug } = useParams();
  const [search] = useSearchParams();
  if (search.get("tab") === "tables") return <Navigate replace to={`/outlet/${encodeURIComponent(outletSlug!)}/menu/tables`} />;
  return <DashboardData<BillerAppData> path={`outlet/${encodeURIComponent(outletSlug!)}/biller-app`}>{(payload) => <View payload={payload} />}</DashboardData>;
}

function View({ payload }: { payload: BillerAppData }) {
  const { tab, people, staff, outletSlug, base, isOwner } = payload;
  const current = TABS.find((t) => t.key === tab)!;

  return (
    <>
      <PageHeader
        title="Billing"
        description="Manage Captain and Billing access and permissions."
        actions={<Button asChild><a href={`${tab === "waiters" ? captainUrl : billingUrl}/outlet/${outletSlug}`} target="_blank" rel="noreferrer"><ExternalLink />{tab === "waiters" ? "Open captain app" : "Open billing app"}</a></Button>}
      />
      <PageTabs
        label="Billing sections"
        tabs={TABS.map((section) => {
          const total = people.filter((person) => person.role === section.role).length;
          return {
            href: `${base}/biller-app?tab=${section.key}`,
            active: section.key === tab,
            label: <>{section.label}<span className="rounded-full bg-muted px-2 py-0.5 text-xs tabular-nums">{total}</span></>,
          };
        })}
        action={isOwner
          ? <AddBillingStaff key={current.role} outletSlug={outletSlug} role={current.role} roleLabel={current.label} staff={staff} />
          : undefined}
      />
      <Card>
        <CardContent className="p-5">
          <PeopleTable people={people.filter((p) => p.role === current.role)} role={current.role} roleLabel={current.label} isOwner={isOwner} outletSlug={outletSlug} />
        </CardContent>
      </Card>
    </>
  );
}
