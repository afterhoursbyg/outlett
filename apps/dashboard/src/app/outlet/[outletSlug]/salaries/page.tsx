import { AlertTriangle, CheckCircle2, Wallet } from "lucide-react";
import Link from "@outlett/api-client/router";

import { EmptyState, PageHeader, ReadOnlyNotice, StatCard } from "@/components/shared/page-parts";
import { SalaryRequestList } from "@/components/salaries/salary-requests";
import { SalaryTable } from "@/components/salaries/salaries";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@ui/card";
import { formatINR } from "@core/lib/format";
import { cn } from "@ui/utils";
import type { ListCtx } from "@/components/shared/list-controls";
import { matchesSearch, paginate, sortRows, type ListSpec } from "@core/lib/list-params";
import { can, roleLabel } from "@outlett/auth/permissions";

import { summarize } from "@outlett/types/salary";

import { useParams } from "react-router";
import { DashboardData } from "@/lib/dashboard-data";
import type { SalariesData } from "@outlett/types/dashboard/outlet/salaries";

const salarySpec = {
  sorts: ["name", "role", "salary", "advance", "balance", "status"],
  defaultSort: "name",
  filters: { status: ["paid", "unpaid"] },
} as const satisfies ListSpec;

const monthLabel = (m: string) => new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${m}-01T00:00:00Z`));

export default function SalariesPage() {
  const { outletSlug } = useParams();
  return <DashboardData<SalariesData> path={`outlet/${encodeURIComponent(outletSlug!)}/salaries`}>{(payload) => <View payload={payload} />}</DashboardData>;
}

function View({ payload }: { payload: SalariesData }) {
  const { month, rows, state, ctx, access, months, outletSlug, pending, today, needsApproval } = payload;
  const s = summarize(month, rows);
  const filtered = rows.filter((r) => (!state.filters.status || (state.filters.status === "paid") === (r.status === "PAID")) && matchesSearch(state.q, r.name, roleLabel(r.role)));
  const sorted = sortRows(filtered, { name: (r) => r.name, role: (r) => roleLabel(r.role), salary: (r) => (r.amountDue ? Number(r.amountDue) : null), advance: (r) => Number(r.advance), balance: (r) => (r.balance !== null ? Number(r.balance) : null), status: (r) => r.status }, state.sort, state.dir);
  const page = paginate(sorted, state.page, state.size);
  const list: ListCtx = { state, spec: salarySpec, extra: { month } };
  const canWrite = !ctx.isPlatformAdmin && can(access.role, "salary:manage");
  const canSetSalary = !ctx.isPlatformAdmin && can(access.role, "salary:set");
  const canDecide = !ctx.isPlatformAdmin && can(access.role, "salary:approve");

  return (
    <>
      <PageHeader title="Salaries" description={`${access.outletName}: monthly pay for every staff member. Mark each salary as paid with the amount settled; if it is not the exact salary, note the reason.`} />
      <div className="mb-6 flex flex-wrap gap-1.5">
        {months.map((m) => (
          <Link key={m} href={`/outlet/${outletSlug}/salaries?month=${m}`} className={cn("rounded-full border px-3 py-1 text-sm transition-colors", m === month ? "border-primary bg-primary text-primary-foreground" : "bg-background text-muted-foreground hover:text-foreground")}>
            {monthLabel(m)}
          </Link>
        ))}
      </div>
      {!canWrite && <div className="mb-6"><ReadOnlyNotice>Read only: salaries can be changed by the owner or accountant of this outlet.</ReadOnlyNotice></div>}
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard label="Payroll" value={formatINR(s.totalDue)} icon={Wallet} hint={`${rows.length} staff · ${monthLabel(month)}`} />
        <StatCard label="Paid" value={formatINR(s.paidAmount)} icon={CheckCircle2} tone="success" hint={`${s.paidCount} paid${s.shortCount ? ` · ${s.shortCount} settled for a different amount` : ""}`} />
        <StatCard label="Unpaid" value={formatINR(s.unpaidAmount)} icon={AlertTriangle} tone={s.unpaidCount ? "warning" : "default"} hint={`${s.unpaidCount} to pay${s.noSalaryCount ? ` · ${s.noSalaryCount} without a salary set` : ""}`} />
      </div>
      {pending.length > 0 && (
        <Card id="approvals" className="mb-6">
          <CardHeader>
            <CardTitle>Approvals</CardTitle>
            <CardDescription>{canDecide ? "Salary and advance changes the owner has asked for. Nothing changes until you approve." : "Salary and advance changes take effect once the accountant approves."}</CardDescription>
          </CardHeader>
          <CardContent><SalaryRequestList outletSlug={outletSlug} pending={pending} canDecide={canDecide} /></CardContent>
        </Card>
      )}
      <Card>
        <CardContent className="p-5">
          {rows.length === 0
            ? <EmptyState icon={Wallet} title="No staff yet" description="Add staff on the Team page to manage their salaries." />
            : <SalaryTable outletSlug={outletSlug} rows={page.rows} list={list} pageMeta={{ ...page, rows: [] }} month={month} today={today} canWrite={canWrite} canSetSalary={canSetSalary} needsApproval={needsApproval} />}
        </CardContent>
      </Card>
    </>
  );
}
