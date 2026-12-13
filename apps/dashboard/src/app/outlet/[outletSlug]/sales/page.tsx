import { CalendarDays, ChevronLeft, ChevronRight, Clock, IndianRupee, Store, TrendingUp, Wallet } from "lucide-react";
import Link from "@outlett/api-client/router";

import { DataTable, EmptyState, PageHeader, StatCard, Td, Th } from "@/components/shared/page-parts";
import { RecordLogsButton } from "@/components/shared/record-logs";
import { SaleForm, SaleRequestDecision, type SavedSale } from "@/components/sales/sales";
import { Badge } from "@ui/badge";
import { Button } from "@ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@ui/card";
import { Tooltip } from "@ui/tooltip";
import { formatDate, formatDateTime, formatINR } from "@core/lib/format";

import type { SaleRow } from "@outlett/types/sales";
import { paymentFields, paymentLabels } from "@outlett/validators/sales";
import { useParams } from "react-router";
import { DashboardData } from "@/lib/dashboard-data";
import type { SalesData } from "@outlett/types/dashboard/outlet/sales";

function addMonths(month: string, n: number) {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

const monthLabel = (month: string) => new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${month}-01T00:00:00Z`));

export default function SalesPage() {
  const { outletSlug } = useParams();
  return <DashboardData<SalesData> path={`outlet/${encodeURIComponent(outletSlug!)}/sales`}>{(payload) => <View payload={payload} />}</DashboardData>;
}

function View({ payload }: { payload: SalesData }) {
  const { month, thisMonth, shown, recent, previous, today, store, subOutlet, requests, canApprove, outletSlug, canWrite } = payload;
  const current = month === thisMonth ? shown : recent;
  const saved: Record<string, SavedSale> = {};
  for (const r of [...(previous?.rows ?? []), ...(current?.rows ?? [])]) saved[r.sale_date] = { cash: r.cash, upi: r.upi, card: r.card, other: r.other, note: r.note, pending: !!r.pending };
  const todaysSale = current?.rows.find((r) => r.sale_date === today);
  const s = shown?.summary;

  return (
    <>
      <PageHeader title="Sales" description={store ? "Record each sub-outlet's daily sale by payment method." : `${subOutlet.name}: the day's sale by payment method. Once saved, changes go to the accountant for approval.`} />

      {requests.length > 0 && (
        <Card className="mb-6 border-amber-200">
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Clock className="size-4 text-amber-600" />{canApprove ? "Changes waiting for your approval" : "Changes waiting for the accountant"}</CardTitle>
            <CardDescription>{canApprove ? "Approve to replace the saved figures, or reject with a reason to keep them." : "The saved figures stay until the accountant approves the change."}</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="divide-y">
              {requests.map((r) => (
                <li key={r.id} className="flex flex-wrap items-start gap-4 py-3 first:pt-0 last:pb-0">
                  <div className="min-w-0 flex-1 text-sm">
                    <p className="font-medium">{r.sub_outlet} · {formatDate(r.sale_date)}</p>
                    <p className="text-xs text-muted-foreground">Requested by {r.requested_by} · {formatDateTime(r.requested_at)}</p>
                    <dl className="mt-2 grid max-w-xl grid-cols-[5rem_1fr] gap-x-3 gap-y-0.5 text-xs">
                      {[...paymentFields, "total" as const].map((f) => r.before[f] !== r.after[f] && (
                        <div key={f} className="contents">
                          <dt className="text-muted-foreground">{f === "total" ? "Total" : paymentLabels[f]}</dt>
                          <dd className="tabular-nums"><span className="text-muted-foreground line-through">{formatINR(r.before[f], true)}</span> → <span className="font-medium">{formatINR(r.after[f], true)}</span></dd>
                        </div>
                      ))}
                      {(r.before.note ?? "") !== (r.after.note ?? "") && (
                        <div className="contents"><dt className="text-muted-foreground">Note</dt><dd>{r.after.note || "—"}</dd></div>
                      )}
                    </dl>
                  </div>
                  {canApprove ? <SaleRequestDecision outletSlug={outletSlug} requestId={r.id} label={`${r.sub_outlet}, ${formatDate(r.sale_date)}`} /> : <Badge variant="warning">Waiting for accountant</Badge>}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {store ? (
        <Card><CardContent className="p-5">
          <EmptyState icon={Store} title="Outlet Store doesn't sell" description="Sales are recorded per sub-outlet. Switch to a sub-outlet in the sidebar to see or record its sales." />
        </CardContent></Card>
      ) : (
        <>
          <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label={`Sales in ${monthLabel(month)}`} value={formatINR(s?.total ?? 0)} icon={TrendingUp} hint={`${s?.days ?? 0} day${s?.days === 1 ? "" : "s"} recorded`} />
            <StatCard label="Average per day" value={formatINR(s && s.days ? s.total / s.days : 0)} icon={CalendarDays} />
            <StatCard label="Today" value={todaysSale ? formatINR(todaysSale.total) : "Not recorded"} icon={IndianRupee} tone={todaysSale ? "success" : "warning"} />
            <StatCard label="Cash · UPI · Card · Other" value={s && s.total > 0 ? paymentFields.map((f) => `${Math.round((s[f] / s.total) * 100)}%`).join(" · ") : "—"} icon={Wallet} />
          </div>

          {canWrite && (
            <Card className="mb-6">
              <CardHeader>
                <CardTitle>Record a sale</CardTitle>
                <CardDescription>One entry per day for {subOutlet.name}. Leave a method blank if nothing was paid that way.</CardDescription>
              </CardHeader>
              <CardContent><SaleForm outletSlug={outletSlug} today={today} saved={saved} /></CardContent>
            </Card>
          )}

          <Card>
            <CardContent className="p-5">
              <div className="mb-4 flex items-center gap-2">
                <Tooltip content="Previous month"><Button asChild variant="outline" size="icon"><Link href={{ query: { month: addMonths(month, -1) } }} aria-label="Previous month"><ChevronLeft /></Link></Button></Tooltip>
                <h2 className="min-w-40 text-center font-semibold">{monthLabel(month)}</h2>
                {month < thisMonth && <Tooltip content="Next month"><Button asChild variant="outline" size="icon"><Link href={{ query: { month: addMonths(month, 1) } }} aria-label="Next month"><ChevronRight /></Link></Button></Tooltip>}
                {month !== thisMonth && <Button asChild variant="ghost" size="sm"><Link href="?">This month</Link></Button>}
              </div>
              {shown && shown.rows.length === 0 ? (
                <p className="rounded-lg border border-dashed py-10 text-center text-sm text-muted-foreground">No sales recorded in {monthLabel(month)}.</p>
              ) : (
                <DataTable>
                  <thead>
                    <tr>
                      <Th>Date</Th>
                      {paymentFields.map((f) => <Th key={f} className="text-right">{paymentLabels[f]}</Th>)}
                      <Th className="text-right">Total</Th>
                      <Th>Recorded by</Th>
                      <Th>Status</Th>
                      <Th className="text-right">Actions</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown?.rows.map((r: SaleRow) => (
                      <tr key={r.id} className="group">
                        <Td className="whitespace-nowrap font-medium">{formatDate(r.sale_date)}</Td>
                        {paymentFields.map((f) => <Td key={f} className="text-right tabular-nums text-muted-foreground">{Number(r[f]) ? formatINR(r[f], true) : "—"}</Td>)}
                        <Td className="text-right font-medium tabular-nums">{formatINR(r.total, true)}</Td>
                        <Td className="text-muted-foreground">{r.recorded_by}</Td>
                        <Td>{r.pending ? <Badge variant="warning">Change waiting</Badge> : r.updated_by ? <Badge variant="secondary">Edited</Badge> : <Badge variant="success">Saved</Badge>}</Td>
                        <Td className="text-right"><div className="flex justify-end"><RecordLogsButton outletSlug={outletSlug} kind="sale" id={r.id} name={`${subOutlet.name} · ${formatDate(r.sale_date)}`} /></div></Td>
                      </tr>
                    ))}
                  </tbody>
                  {shown && shown.rows.length > 0 && (
                    <tfoot>
                      <tr className="font-semibold">
                        <td className="pt-3 pr-3">Total</td>
                        {paymentFields.map((f) => <td key={f} className="pt-3 pr-3 text-right tabular-nums">{formatINR(shown.summary[f], true)}</td>)}
                        <td className="pt-3 pr-3 text-right tabular-nums">{formatINR(shown.summary.total, true)}</td>
                        <td colSpan={3} />
                      </tr>
                    </tfoot>
                  )}
                </DataTable>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </>
  );
}
