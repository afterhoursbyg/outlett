import { ExternalLink, ReceiptText } from "lucide-react";
import Link from "@outlett/api-client/router";

import { AddBillingStaff, PermissionSettings } from "@/components/billing/permission-settings";
import { TablesManager } from "@/components/billing/tables";
import { DataTable, EmptyState, PageHeader, Td, Th } from "@/components/shared/page-parts";

import { BILLING_PERMISSIONS, effectiveBillingPermissions, type BillingRole } from "@outlett/auth/billing-permissions";

import { Badge } from "@ui/badge";
import { Button } from "@ui/button";
import { Card, CardContent } from "@ui/card";
import { cn } from "@ui/utils";
import { useParams } from "react-router";
import { DashboardData } from "@/lib/dashboard-data";
import type { BillerAppData } from "@outlett/types/dashboard/outlet/biller-app";

const TABS = [
  { key: "billers", label: "Biller", role: "BILLER" },
  { key: "waiters", label: "Waiter / Captain", role: "WAITER" },
  { key: "tables", label: "Tables" },
] as const;

type TabKey = (typeof TABS)[number]["key"];

const billingUrl = import.meta.env.VITE_BILLING_URL ?? "http://localhost:3001";
const captainUrl = import.meta.env.VITE_CAPTAIN_URL ?? "http://localhost:3002";

function PeopleTable({ people, role, roleLabel, isOwner, outletSlug }: { people: BillerAppData["people"]; role: BillingRole; roleLabel: string; isOwner: boolean; outletSlug: string }) {
  return (
    <DataTable>
      <thead>
        <tr><Th>{roleLabel} name</Th><Th>Username</Th><Th>Works in</Th><Th>Permissions</Th><Th>App access</Th><Th className="text-right">Action</Th></tr>
      </thead>
      <tbody>
        {people.length === 0 && <tr><Td colSpan={6} className="py-10 text-center text-muted-foreground">No {roleLabel.toLowerCase()} assignments yet.</Td></tr>}
        {people.map((p) => {
          const allowed = effectiveBillingPermissions(p.role, p.billingPermissions);
          return (
            <tr key={p.id}>
              <Td className="font-medium">{p.name}</Td>
              <Td className="font-mono text-xs text-muted-foreground">{p.username ?? "—"}</Td>
              <Td className={cn(!p.subOutletName && "text-amber-700")}>{p.subOutletName ?? "No sub-outlet"}</Td>
              <Td>
                <div className="flex max-w-md flex-wrap gap-1">
                  {allowed.length === 0 && <span className="text-sm text-muted-foreground">Nothing yet</span>}
                  {BILLING_PERMISSIONS.filter((b) => allowed.includes(b.key)).map((b) => <Badge key={b.key} variant="secondary">{b.label}</Badge>)}
                </div>
              </Td>
              <Td>{p.status === "ACTIVE"
                ? allowed.length > 0 && p.subOutletActive ? <Badge variant="success">Enabled</Badge> : <Badge variant="secondary">No access</Badge>
                : <Badge variant="destructive">{p.status === "LOCKED" ? "Locked" : "Disabled"}</Badge>}</Td>
              <Td className="text-right">
                <div className="flex justify-end"><PermissionSettings outletSlug={outletSlug} role={role} roleLabel={roleLabel} canEdit={isOwner} person={{ id: p.id, name: p.name, permissions: allowed }} /></div>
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
  return <DashboardData<BillerAppData> path={`outlet/${encodeURIComponent(outletSlug!)}/biller-app`}>{(payload) => <View payload={payload} />}</DashboardData>;
}

function View({ payload }: { payload: BillerAppData }) {
  const { tab, people, staff, outletSlug, base, isOwner, subOutlet, tables, canWrite } = payload;
  const current = TABS.find((t) => t.key === tab)!;
  const count = (key: TabKey) => { const t = TABS.find((x) => x.key === key)!; return "role" in t ? people.filter((p) => p.role === t.role).length : null; };

  return (
    <>
      <PageHeader
        title="Billing"
        description="Manage Captain and Billing access, permissions, and dining tables."
        actions={<Button asChild><a href={`${tab === "waiters" ? captainUrl : billingUrl}/outlet/${outletSlug}`} target="_blank" rel="noreferrer"><ExternalLink />{tab === "waiters" ? "Open captain app" : "Open billing app"}</a></Button>}
      />
      <Card>
        <div className="flex gap-1 overflow-x-auto border-b px-3">
          {TABS.map((t) => (
            <Link key={t.key} href={`${base}/biller-app?tab=${t.key}`} aria-current={t.key === tab ? "page" : undefined}
              className={cn("-mb-px flex shrink-0 items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition-colors", t.key === tab ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}>
              {t.label}
              {count(t.key) !== null && <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium tabular-nums text-muted-foreground">{count(t.key)}</span>}
            </Link>
          ))}
        </div>
        <CardContent className="p-5">
          {"role" in current && (
            <>
              {isOwner && <div className="mb-4 flex justify-end"><AddBillingStaff key={current.role} outletSlug={outletSlug} role={current.role} roleLabel={current.label} staff={staff} /></div>}
              <PeopleTable people={people.filter((p) => p.role === current.role)} role={current.role} roleLabel={current.label} isOwner={isOwner} outletSlug={outletSlug} />
            </>
          )}
          {tab === "tables" && (subOutlet.outletStock
            ? <EmptyState icon={ReceiptText} title={`${subOutlet.name} has no tables`} description="Tables belong to sub-outlets. Switch to a sub-outlet from the location picker in the sidebar." />
            : <><p className="mb-4 text-sm text-muted-foreground">Tables of <span className="font-medium text-foreground">{subOutlet.name}</span>. Switch sub-outlet in the sidebar to set up another one.</p><TablesManager outletSlug={outletSlug} tables={tables} canWrite={canWrite} /></>)}
        </CardContent>
      </Card>
    </>
  );
}
