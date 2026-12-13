import { AlertTriangle, ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Boxes, CheckCircle2, ChevronDown, ClipboardCheck, FileClock, PackageCheck, Wallet, PackagePlus, ShoppingCart } from "lucide-react";
import Link from "@outlett/api-client/router";

import { DailyBarChart, RankedBars } from "@/components/shared/charts";
import { SalesStatistics } from "@/components/billing/sales-statistics";
import { salesPeriodLabel } from "@/components/billing/sales-period";
import { InventoryInsightsPanel } from "@/components/inventory/inventory-insights-panel";
import { OutletIssuesSummary } from "@/components/inventory/outlet-issues-summary";
import { DataTable, PageHeader, StatCard, Td, Th } from "@/components/shared/page-parts";
import { Badge } from "@ui/badge";
import { Button } from "@ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@ui/card";
import { formatDate, formatDateTime, formatINR, formatQty, humanize, todayIST } from "@core/lib/format";
import { cn } from "@ui/utils";

import { can, roleLabel } from "@outlett/auth/permissions";
import type { SalesSummary } from "@outlett/types/billing";

import { type SalaryRow, type SalarySummary } from "@outlett/services/salaries";

import { useParams } from "react-router";
import { DashboardData, type DashboardRequestState } from "@/lib/dashboard-data";
import type { OutletDashboardData } from "@outlett/types/dashboard/outlet/overview";

const movementTone: Record<string, string> = {
  PURCHASE: "text-emerald-700 bg-emerald-50",
  OPENING: "text-sky-700 bg-sky-50",
  TRANSFER_IN: "text-sky-700 bg-sky-50",
  TRANSIT_RETURN: "text-sky-700 bg-sky-50",
  WASTAGE: "text-amber-700 bg-amber-50",
  TRANSFER_OUT: "text-violet-700 bg-violet-50",
};

const statusBadge = { OPEN: ["Running", "warning"], BILLED: ["Bill printed", "default"], SETTLED: ["Settled", "success"], CANCELLED: ["Cancelled", "destructive"] } as const;

const typeLabel = { DINE_IN: "Dine in", TAKEAWAY: "Pick Up", DELIVERY: "Delivery" } as const;

function greeting() {
  const hour = Number(new Intl.DateTimeFormat("en-IN", { hour: "numeric", hour12: false, timeZone: "Asia/Kolkata" }).format(new Date()));
  return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
}

function SalaryCard({ salary, salaryMonth, base }: { salary: { summary: SalarySummary; unpaid: SalaryRow[] }; salaryMonth: string; base: string }) {
  return (
    <Card className="mt-6">
          <CardHeader className="flex-row items-start justify-between gap-4">
            <div><CardTitle>Salaries, {new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${salaryMonth}-01T00:00:00Z`))}</CardTitle><CardDescription>Staff pay for this outlet: paid and still unpaid</CardDescription></div>
            <Button asChild variant="ghost" size="sm"><Link href={`${base}/salaries`}>All salaries</Link></Button>
          </CardHeader>
          <CardContent>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-lg bg-muted/60 p-3"><p className="text-xs text-muted-foreground">Payroll</p><p className="mt-1 text-lg font-semibold tabular-nums">{formatINR(salary.summary.totalDue)}</p></div>
              <div className="rounded-lg bg-emerald-50 p-3"><p className="text-xs text-emerald-800">Paid ({salary.summary.paidCount})</p><p className="mt-1 text-lg font-semibold tabular-nums text-emerald-800">{formatINR(salary.summary.paidAmount)}</p></div>
              <div className={cn("rounded-lg p-3", salary.summary.unpaidCount ? "bg-amber-50" : "bg-muted/60")}><p className={cn("text-xs", salary.summary.unpaidCount ? "text-amber-800" : "text-muted-foreground")}>Unpaid ({salary.summary.unpaidCount})</p><p className={cn("mt-1 text-lg font-semibold tabular-nums", salary.summary.unpaidCount && "text-amber-800")}>{formatINR(salary.summary.unpaidAmount)}</p></div>
            </div>
            {salary.unpaid.length > 0 && (
              <ul className="mt-3 divide-y">
                {salary.unpaid.slice(0, 5).map((r) => (
                  <li key={r.userId} className="flex items-center justify-between gap-3 py-2 text-sm"><span className="truncate font-medium">{r.name}<span className="ml-2 text-xs font-normal text-muted-foreground">{roleLabel(r.role)}</span></span><span className="shrink-0 tabular-nums text-muted-foreground">{formatINR(r.balance, true)}</span></li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
  );
}

function BillsForPeriod({ summary }: { summary: SalesSummary }) {
  const showDate = summary.range.from !== summary.range.to;
  return (
    <details className="group border-t">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 py-3 text-sm font-medium marker:content-none [&::-webkit-details-marker]:hidden">
        Bills for {salesPeriodLabel(summary.range, true)}
        <ChevronDown className="size-4 text-muted-foreground group-open:rotate-180" aria-hidden="true" />
      </summary>
      {Number(summary.discount) > 0 && <p className="mb-3 text-sm text-muted-foreground">Discounts on settled bills {formatINR(summary.discount, true)}</p>}
      <DataTable>
        <thead><tr>{showDate && <Th>Date</Th>}<Th>Bill</Th><Th>Type</Th><Th>Taken by</Th><Th className="text-right">Items</Th><Th className="text-right">Discount</Th><Th className="text-right">Total</Th><Th>Status</Th></tr></thead>
        <tbody>
          {summary.bills.length === 0 && <tr><Td colSpan={showDate ? 8 : 7} className="py-10 text-center text-muted-foreground">No bills for this period.</Td></tr>}
          {summary.bills.map((b) => (
            <tr key={b.id} className={cn(b.status === "CANCELLED" && "opacity-60")}>
              {showDate && <Td className="whitespace-nowrap text-muted-foreground">{formatDate(b.businessDate)}</Td>}
              <Td className="font-medium tabular-nums">#{b.orderNo}</Td>
              <Td>{typeLabel[b.type]}{b.tableName && <span className="text-muted-foreground"> · Table {b.tableName}</span>}</Td>
              <Td className="text-muted-foreground">{b.createdByName}</Td>
              <Td className="text-right tabular-nums">{b.items}</Td>
              <Td className="text-right tabular-nums">{Number(b.discount) > 0 ? formatINR(b.discount, true) : "—"}</Td>
              <Td className="text-right font-medium tabular-nums">{formatINR(b.total, true)}</Td>
              <Td><Badge variant={statusBadge[b.status][1]}>{statusBadge[b.status][0]}</Badge></Td>
            </tr>
          ))}
        </tbody>
      </DataTable>
    </details>
  );
}

export default function OutletDashboardPage() {
  const { outletSlug } = useParams();
  return <DashboardData<OutletDashboardData> path={`outlet/${encodeURIComponent(outletSlug!)}/overview`}>{(payload, request) => <View payload={payload} request={request} />}</DashboardData>;
}

function View({ payload, request }: { payload: OutletDashboardData; request: DashboardRequestState }) {
  if (payload.view === "restricted") {
    const { session, access, salary, salaryMonth, base } = payload;
    return (
      <>
        <PageHeader title={`${greeting()}, ${session.user.name.split(" ")[0]}`} description={`${access.outletName} · payroll`} />
        <SalaryCard salary={salary} salaryMonth={salaryMonth} base={base} />
      </>
    );
  }
  const { d, ctx, access, base, salary, salaryMonth, subOutlet, session, showBills, bills, outletSlug, issues, inventoryInsights } = payload;
  const closedToday = !!d.lastClosingDate && d.lastClosingDate >= todayIST();
  const canWrite = !ctx.isPlatformAdmin && can(access.role, "purchase:post");

  const attention = [
    d.lowStock.length > 0 && { href: `${base}/inventory/stock?status=LOW`, icon: AlertTriangle, tone: "bg-amber-50 text-amber-700", title: `${d.lowStock.length} item${d.lowStock.length === 1 ? "" : "s"} at or below alert level`, note: "Review before the next order" },
    d.inTransitIn.count > 0 && { href: `${base}/inventory/transfers`, icon: ArrowDownLeft, tone: "bg-sky-50 text-sky-700", title: `${d.inTransitIn.count} incoming transfer${d.inTransitIn.count === 1 ? "" : "s"} waiting`, note: `${formatINR(d.inTransitIn.value)} in transit to you` },
    d.pendingApprovals > 0 && { href: `${base}/inventory/wastage`, icon: FileClock, tone: "bg-violet-50 text-violet-700", title: `${d.pendingApprovals} approval${d.pendingApprovals === 1 ? "" : "s"} pending`, note: "Wastage above the owner threshold" },
    salary && salary.summary.unpaidCount > 0 && { href: `${base}/salaries`, icon: Wallet, tone: "bg-rose-50 text-rose-700", title: `${salary.summary.unpaidCount} salar${salary.summary.unpaidCount === 1 ? "y" : "ies"} unpaid for ${new Intl.DateTimeFormat("en-IN", { month: "long", timeZone: "UTC" }).format(new Date(`${salaryMonth}-01T00:00:00Z`))}`, note: `${formatINR(salary.summary.unpaidAmount)} still to pay` },
    subOutlet.outletStock && d.draftPurchases > 0 && { href: `${base}/inventory/purchases`, icon: ShoppingCart, tone: "bg-muted text-foreground", title: `${d.draftPurchases} purchase draft${d.draftPurchases === 1 ? "" : "s"} not posted`, note: "Drafts do not move stock" },
  ].filter(Boolean) as { href: string; icon: typeof Boxes; tone: string; title: string; note: string }[];

  return (
    <>
      <PageHeader
        title={`${greeting()}, ${session.user.name.split(" ")[0]}`}
        description={`${access.outletName} · ${subOutlet.name} · closed through ${d.lastClosingDate ? formatDate(d.lastClosingDate) : "no day yet"}`}
        actions={canWrite && (
          <>
            <Button asChild variant="outline"><Link href={`${base}/inventory/wastage`}><AlertTriangle />Log wastage</Link></Button>
            <Button asChild><Link href={`${base}/inventory/purchases`}><PackagePlus />Record purchase</Link></Button>
          </>
        )}
      />

      {showBills && (
        <SalesStatistics summary={bills} location={subOutlet.name} isFetching={request.isFetching} failed={!!request.error} refresh={request.refresh}>
          {bills && <BillsForPeriod summary={bills} />}
        </SalesStatistics>
      )}

      <section id="inventory" aria-labelledby="inventory-heading" className="scroll-mt-20">
        <h2 id="inventory-heading" className="mb-4 text-lg font-semibold">Inventory</h2>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label="Raw material stock" value={formatINR(d.rawStock.value)} icon={Boxes} hint={`${d.rawStock.items} active raw materials · weighted average cost`} />
          {d.productStock.enabled && <StatCard label="Product stock" value={formatINR(d.productStock.value)} icon={PackageCheck} hint={`${d.productStock.items} active products · weighted average cost`} />}
          <StatCard label="Outlet purchases this month" value={formatINR(d.purchasesMonth)} icon={ShoppingCart} hint={`${formatINR(d.purchasesWeek)} this week`} />
          <StatCard
            label="Wastage this month"
            value={formatINR(d.wastageMonth)}
            icon={AlertTriangle}
            hint={`${formatINR(d.wastageWeek)} this week at ${subOutlet.name}`}
          />
          <StatCard
            label="Earlier transfers waiting"
            value={formatINR(Number(d.inTransitOut.value) + Number(d.inTransitIn.value))}
            icon={ArrowLeftRight}
            hint={`${d.inTransitOut.count} sent · ${d.inTransitIn.count} to accept`}
          />
        </div>

        <OutletIssuesSummary outletSlug={outletSlug} outletName={access.outletName} issues={issues} />
        <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-[1.6fr_1fr]">
          <Card>
            <CardHeader className="flex-row items-start justify-between gap-4">
              <div><CardTitle>Outlet purchases</CardTitle><CardDescription>Value purchased per day, last 14 days</CardDescription></div>
              <Badge variant="secondary">{formatINR(d.daily.reduce((a, r) => a + Number(r.purchases), 0))}</Badge>
            </CardHeader>
            <CardContent><DailyBarChart data={d.daily.map((r) => ({ day: r.day, value: r.purchases }))} emptyLabel="No purchases posted in the last 14 days" /></CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Outlet alerts</CardTitle><CardDescription>Alerts for this outlet right now</CardDescription></CardHeader>
            <CardContent className="space-y-2">
              {attention.length === 0 ? (
                <div className="flex items-center gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800"><CheckCircle2 className="size-5" />All clear. Nothing is waiting on you.</div>
              ) : attention.map(({ href, icon: Icon, tone, title, note }) => (
                <Link key={title} href={href} className="flex items-center gap-3 rounded-lg border p-3 transition-colors hover:bg-muted/50">
                  <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg", tone)}><Icon className="size-4" /></span>
                  <span className="min-w-0 flex-1"><span className="block text-sm font-medium">{title}</span><span className="mt-0.5 block truncate text-xs text-muted-foreground">{note}</span></span>
                  <ArrowUpRight className="size-4 text-muted-foreground" />
                </Link>
              ))}
              <div className="grid grid-cols-2 gap-2 pt-2 text-xs">
                <div className="rounded-lg bg-muted/60 p-3"><p className="text-muted-foreground">Wastage logged today</p><p className="mt-1 text-lg font-semibold tabular-nums">{d.wastageToday}</p></div>
                <div className="rounded-lg bg-muted/60 p-3"><p className="text-muted-foreground">Last closing</p><p className="mt-1 text-lg font-semibold">{d.lastClosingDate ? formatDate(d.lastClosingDate) : "—"}</p></div>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Stock value by category</CardTitle><CardDescription>Where your money sits on the shelf</CardDescription></CardHeader>
            <CardContent><RankedBars rows={d.byCategory.map((r) => ({ label: r.category, value: r.value }))} empty="No stock on hand yet" /></CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Wastage by reason</CardTitle><CardDescription>Posted value, last 30 days</CardDescription></CardHeader>
            <CardContent><RankedBars tone="warning" rows={d.wastageByReason.map((r) => ({ label: humanize(r.reason), value: r.value }))} empty="No wastage in the last 30 days" /></CardContent>
          </Card>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-[1.6fr_1fr]">
          <Card>
            <CardHeader className="flex-row items-start justify-between gap-4">
              <div><CardTitle>Recent stock movements</CardTitle><CardDescription>Latest entries in the append-only ledger</CardDescription></div>
              {can(access.role, "reports:read") && <Button asChild variant="ghost" size="sm"><Link href={`${base}/inventory/reports`}>Full ledger</Link></Button>}
            </CardHeader>
            <CardContent>
              {d.recent.length === 0 ? <p className="py-8 text-center text-sm text-muted-foreground">No movements yet. Add items with opening stock or post a purchase.</p> : (
                <ul className="divide-y">
                  {d.recent.map((m) => (
                    <li key={m.id} className="flex items-center gap-3 py-2.5 first:pt-0">
                      <span className={cn("rounded-md px-2 py-1 text-[11px] font-semibold", movementTone[m.type] ?? "bg-muted text-foreground")}>{humanize(m.type)}</span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{m.itemName}</p>
                        <p className="text-xs text-muted-foreground">{m.userName} · {formatDateTime(m.createdAt)}</p>
                      </div>
                      <div className="text-right text-sm tabular-nums">
                        <p className={cn("font-medium", Number(m.qtyBase) < 0 ? "text-red-600" : "text-emerald-700")}>{Number(m.qtyBase) > 0 ? "+" : ""}{formatQty(m.qtyBase, m.baseUnit)}</p>
                        <p className="text-xs text-muted-foreground">{formatINR(m.value)}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <div className="space-y-6">
            <Card>
              <CardHeader><CardTitle>Wastage, last 14 days</CardTitle><CardDescription>Posted value per day</CardDescription></CardHeader>
              <CardContent><DailyBarChart tone="warning" data={d.daily.map((r) => ({ day: r.day, value: r.wastage }))} emptyLabel="No wastage posted" /></CardContent>
            </Card>
            {can(access.role, "closing:submit") && (
              <Card>
                <CardContent className="flex items-center gap-3 p-5">
                  <span className="rounded-lg bg-secondary p-2 text-primary"><ClipboardCheck className="size-4" /></span>
                  <div className="flex-1 text-sm"><p className="font-medium">Daily closing · {closedToday ? "Closed" : "Open"}</p><p className="text-muted-foreground">Last closing {d.lastClosingDate ? formatDate(d.lastClosingDate) : "never"}</p></div>
                  <Button asChild variant="outline" size="sm"><Link href={`${base}/inventory/closing`}>Open</Link></Button>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
        {inventoryInsights && <InventoryInsightsPanel insights={inventoryInsights} base={base} />}
      </section>

      {salary && <SalaryCard salary={salary} salaryMonth={salaryMonth} base={base} />}
    </>
  );
}
