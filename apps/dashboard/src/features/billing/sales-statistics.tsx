import { DataTable } from "@ui/data-table";
import { Bike, ChartColumn, ChevronDown, PaperBag, RefreshCw, Utensils } from "lucide-react";
import { useState, type ReactNode } from "react";
import { formatCompactINR, formatINR } from "@core/lib/format";
import type { OrderType, SalesSummary } from "@outlett/types/billing";
import { Badge } from "@ui/badge";
import { Button } from "@ui/button";
import { Card } from "@ui/card";
import { Tooltip } from "@ui/tooltip";
import { cn } from "@ui/utils";

import { niceMax } from "@/shared/ui/charts";
import { SalesDatePicker } from "./sales-date-picker";
import { dayDifference, salesPeriodLabel, shiftDay } from "./sales-period";

const channels = [
  { key: "DINE_IN", label: "Dine In", icon: Utensils, bar: "bg-primary", tile: "bg-secondary text-primary" },
  { key: "TAKEAWAY", label: "Pick Up", icon: PaperBag, bar: "bg-emerald-500", tile: "bg-emerald-50 text-emerald-700" },
  { key: "DELIVERY", label: "Delivery", icon: Bike, bar: "bg-orange-500", tile: "bg-orange-50 text-orange-700" },
] as const;

const paymentModes = [
  { key: "cash", label: "Cash", color: "bg-primary" },
  { key: "card", label: "Card", color: "bg-violet-500" },
  { key: "upi", label: "UPI", color: "bg-teal-500" },
  { key: "other", label: "Other", color: "bg-orange-500" },
] as const;

const businessHour = new Intl.DateTimeFormat("en-IN", { hour: "2-digit", hourCycle: "h23", timeZone: "Asia/Kolkata" });
const timeLabel = (hour: number) => `${hour % 12 || 12} ${hour < 12 ? "am" : "pm"}`;
const money = (amount: number) => formatINR(amount, amount % 1 !== 0);
const paise = (amount: string) => Math.round(Number(amount) * 100);
const percent = (value: number, total: number) => total > 0 ? 100 * value / total : 0;
const orderCount = (count: number) => `${count} ${count === 1 ? "order" : "orders"}`;

function salesByChannel(summary: SalesSummary) {
  const { from, to } = summary.range;
  const days = dayDifference(from, to) + 1;
  const singleDay = days === 1;
  const daysPerBar = Math.ceil(days / 7);
  const spansYears = from.slice(0, 4) !== to.slice(0, 4);
  const periods = Array.from({ length: singleDay ? 6 : Math.ceil(days / daysPerBar) }, (_, index) => {
    const label = singleDay
      ? `${timeLabel(index * 4)}–${timeLabel(((index + 1) * 4) % 24)}`
      : salesPeriodLabel({ from: shiftDay(from, index * daysPerBar), to: shiftDay(from, Math.min(days - 1, (index + 1) * daysPerBar - 1)) }, spansYears);
    return { label, sales: { DINE_IN: 0, TAKEAWAY: 0, DELIVERY: 0 } };
  });
  const totals = {
    DINE_IN: { sales: 0, count: 0, elapsed: 0, timed: 0 },
    TAKEAWAY: { sales: 0, count: 0, elapsed: 0, timed: 0 },
    DELIVERY: { sales: 0, count: 0, elapsed: 0, timed: 0 },
  } satisfies Record<OrderType, { sales: number; count: number; elapsed: number; timed: number }>;
  let unpaid = 0;
  for (const bill of summary.bills) {
    const amount = paise(bill.total);
    if (bill.status === "BILLED") unpaid += amount;
    if (bill.status !== "SETTLED") continue;
    const channel = totals[bill.type];
    channel.sales += amount;
    channel.count++;
    const opened = Date.parse(bill.createdAt);
    if (singleDay && Number.isFinite(opened)) {
      periods[Math.floor(Number(businessHour.format(opened)) / 4)].sales[bill.type] += amount;
    } else if (!singleDay) {
      const period = periods[Math.floor(dayDifference(from, bill.businessDate) / daysPerBar)];
      if (period) period.sales[bill.type] += amount;
    }
    const elapsed = bill.settledAt ? (Date.parse(bill.settledAt) - opened) / 60_000 : NaN;
    if (Number.isFinite(elapsed) && elapsed >= 0) {
      channel.elapsed += elapsed;
      channel.timed++;
    }
  }
  return { periods, totals, unpaid, singleDay };
}

function PaymentSummary({ summary, unpaid }: { summary: SalesSummary; unpaid: number }) {
  const payments = paymentModes.map((mode) => ({ ...mode, amount: paise(summary[mode.key]) }));
  const paidTotal = payments.reduce((sum, payment) => sum + payment.amount, 0);
  return (
    <div className="rounded-xl border border-border/70 bg-muted/60 p-4 sm:p-5">
      <h3 className="font-semibold">Total sales</h3>
      <p className="mt-1 text-sm text-muted-foreground">{salesPeriodLabel(summary.range, true)} · {orderCount(summary.settled)} settled</p>
      <p className="mt-3 break-words text-3xl font-semibold tracking-tight tabular-nums sm:text-4xl">{money(Number(summary.sales))}</p>
      <div className="mt-4 flex h-2 overflow-hidden rounded-full bg-border" aria-hidden="true">
        {payments.map((payment) => <span key={payment.key} className={payment.color} style={{ width: `${percent(payment.amount, paidTotal)}%` }} />)}
      </div>
      <dl className="mt-3 divide-y">
        {payments.map((payment) => (
          <div key={payment.key} className="grid grid-cols-[1fr_auto_auto] items-center gap-x-3 py-2.5 text-sm">
            <dt className="flex items-center gap-2 text-muted-foreground"><span aria-hidden="true" className={cn("size-2.5 shrink-0 rounded-full", payment.color)} />{payment.label}</dt>
            <dd className="text-right font-semibold tabular-nums">{money(payment.amount / 100)}</dd>
            <dd className="min-w-[3.25rem] text-right text-xs tabular-nums text-muted-foreground">{percent(payment.amount, paidTotal).toFixed(1)}%</dd>
          </div>
        ))}
        <div className="flex items-center justify-between gap-3 py-2.5 text-sm">
          <dt className="flex items-center gap-2 text-muted-foreground"><span aria-hidden="true" className="size-2.5 rounded-full bg-amber-500" />Unpaid bills</dt>
          <dd className="text-right font-semibold tabular-nums">{money(unpaid / 100)}</dd>
        </div>
      </dl>
      {paidTotal > paise(summary.sales) && <p className="mt-2 text-xs text-muted-foreground">Payment amounts include tips.</p>}
    </div>
  );
}

function ChannelChart({ periods, table, singleDay }: { periods: ReturnType<typeof salesByChannel>["periods"]; table: boolean; singleDay: boolean }) {
  const gridTemplateColumns = `repeat(${periods.length}, minmax(0, 1fr))`;
  if (table) return (
    <DataTable className="mx-0 px-0 overflow-x-auto rounded-lg border" tableClassName="min-w-0">
        <caption className="sr-only">Settled sales by period and channel</caption>
        <thead className="bg-muted/60 text-muted-foreground">
          <tr><th scope="col" className="px-3 py-2">{singleDay ? "Time (IST)" : "Business date"}</th>{channels.map(({ key, label }) => <th key={key} scope="col" className="px-3 py-2 text-right">{label}</th>)}</tr>
        </thead>
        <tbody className="divide-y">
          {periods.map(({ label, sales }) => (
            <tr key={label}>
              <th scope="row" className="px-3 py-2 font-medium whitespace-nowrap">{label}</th>
              {channels.map(({ key }) => <td key={key} className="px-3 py-2 text-right tabular-nums">{money(sales[key] / 100)}</td>)}
            </tr>
          ))}
        </tbody>
      </DataTable>
  );
  const rows = periods.map((period) => ({ ...period, total: channels.reduce((sum, { key }) => sum + period.sales[key], 0) }));
  const peak = Math.max(...rows.map(({ total }) => total));
  const axisMax = peak > 0 ? niceMax(peak / 400) * 400 : 10_000;
  const ticks = [1, 0.75, 0.5, 0.25, 0];

  return (
    <div>
      <div className="grid grid-cols-[3rem_minmax(0,1fr)] gap-2">
        <div aria-hidden="true" className="relative h-48 text-right text-[11px] leading-none tabular-nums text-muted-foreground sm:h-56">
          {ticks.map((tick) => <span className="absolute right-0 -translate-y-1/2" key={tick} style={{ top: `${(1 - tick) * 100}%` }}>{formatCompactINR(axisMax * tick / 100)}</span>)}
        </div>
        <div>
          <div className="relative h-48 sm:h-56">
            {ticks.map((tick) => <div aria-hidden="true" className={cn("absolute inset-x-0 border-t", tick !== 0 && "border-dashed border-border/80")} key={tick} style={{ top: `${(1 - tick) * 100}%` }} />)}
            <div className="relative grid h-full gap-1" style={{ gridTemplateColumns }}>
              {rows.map(({ label, sales, total }) => (
                <Tooltip key={label} content={
                  <div className="space-y-1">
                    <p className="font-semibold">{label}{singleDay && " IST"}</p>
                    {channels.map(({ key, label: name }) => <div key={key} className="flex justify-between gap-4"><span>{name}</span><span>{money(sales[key] / 100)}</span></div>)}
                  </div>
                }>
                  <button
                    type="button"
                    className="flex h-full items-end justify-center rounded-t-md hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                    aria-label={`${label}${singleDay ? " IST" : ""}, ${channels.map(({ key, label: name }) => `${name} ${money(sales[key] / 100)}`).join(", ")}`}
                  >
                    <span aria-hidden="true" className="flex w-3/5 max-w-14 flex-col-reverse overflow-hidden rounded-t" style={{ height: `${percent(total, axisMax)}%` }}>
                      {channels.map(({ key, bar }) => <span key={key} className={bar} style={{ height: `${percent(sales[key], total)}%` }} />)}
                    </span>
                  </button>
                </Tooltip>
              ))}
            </div>
            {peak === 0 && <p className="pointer-events-none absolute inset-0 grid place-items-center p-4 text-center text-sm text-muted-foreground">No settled sales for this period.</p>}
          </div>
          <div aria-hidden="true" className="mt-3 grid gap-1 text-center text-[10px] leading-tight text-muted-foreground sm:text-xs" style={{ gridTemplateColumns }}>
            {rows.map(({ label }) => <span key={label} className="wrap-anywhere">{label}</span>)}
          </div>
        </div>
      </div>
      <ul className="mt-5 flex flex-wrap justify-center gap-x-5 gap-y-2 text-xs text-muted-foreground">
        {channels.map(({ key, label, bar }) => <li key={key} className="flex items-center gap-1.5"><span aria-hidden="true" className={cn("size-2.5 rounded-full", bar)} />{label}</li>)}
      </ul>
    </div>
  );
}

export function SalesStatistics({ summary, location, isFetching, failed, refresh, children }: {
  summary: SalesSummary | null;
  location: string;
  isFetching: boolean;
  failed: boolean;
  refresh: () => void;
  children?: ReactNode;
}) {
  const [table, setTable] = useState(false);
  const data = summary ? salesByChannel(summary) : null;

  return (
    <Card className="@container mb-6 w-full p-4 sm:p-6">
      <section aria-labelledby="sales-heading" aria-busy={isFetching} className="space-y-5">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="sales-heading" className="text-xl font-semibold tracking-tight">Sales statistics</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">{location}</p>
          </div>
          {summary && (
            <div className="ml-auto flex items-center gap-2">
              <SalesDatePicker selected={summary.range} />
              <Button variant="outline" size="icon" type="button" disabled={isFetching} onClick={refresh} aria-label="Refresh sales statistics">
                <RefreshCw className={cn(isFetching && "motion-safe:animate-spin")} />
              </Button>
            </div>
          )}
        </header>
        {failed && <p role="alert" className="text-sm text-destructive">Could not refresh sales statistics. Try refreshing again.</p>}
        {summary && data ? (
          <>
            <div className="grid gap-5 @3xl:grid-cols-[minmax(15rem,1fr)_minmax(0,2fr)] @3xl:gap-7">
              <PaymentSummary summary={summary} unpaid={data.unpaid} />
              <div className="min-w-0 space-y-4 @3xl:pt-1">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="font-semibold">Sales by channel</h3>
                    <p className="mt-1 text-xs text-muted-foreground">Settled sales by {data.singleDay ? "order time · IST" : "business date"}</p>
                  </div>
                  <p className="flex items-baseline gap-2 text-sm text-muted-foreground">Total orders <strong className="text-2xl font-semibold text-foreground tabular-nums">{summary.bills.length}</strong></p>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
                  <div className="flex flex-wrap gap-1.5">
                    <Badge variant="success">{summary.settled} settled</Badge>
                    <Badge variant="secondary">{summary.running} running</Badge>
                    <Badge variant={summary.cancelled ? "destructive" : "secondary"}>{summary.cancelled} cancelled</Badge>
                  </div>
                  <label className="relative flex items-center">
                    <ChartColumn aria-hidden="true" className="pointer-events-none absolute left-2.5 size-4 text-muted-foreground" />
                    <select aria-label="Sales chart display" value={table ? "table" : "columns"} onChange={(event) => setTable(event.target.value === "table")} className="h-8 cursor-pointer appearance-none rounded-lg border bg-background pr-8 pl-8 text-sm focus-visible:ring-2 focus-visible:ring-ring">
                      <option value="columns">Columns</option>
                      <option value="table">Table</option>
                    </select>
                    <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-2 size-4 text-muted-foreground" />
                  </label>
                </div>
                <ChannelChart periods={data.periods} table={table} singleDay={data.singleDay} />
              </div>
            </div>
            <div className="grid divide-y border-t @xl:grid-cols-3 @xl:divide-x @xl:divide-y-0">
              {channels.map(({ key, label, icon: Icon, tile, bar }) => {
                const channel = data.totals[key];
                const share = percent(channel.sales, paise(summary.sales));
                return (
                  <div key={key} className="space-y-2 py-4 @xl:px-5 @xl:first:pl-0 @xl:last:pr-0">
                    <h3 className="flex items-center gap-2.5 text-sm font-semibold">
                      <span className={cn("grid size-9 shrink-0 place-items-center rounded-lg", tile)}><Icon className="size-4" aria-hidden="true" /></span>{label}
                    </h3>
                    <p className="text-2xl font-semibold tracking-tight tabular-nums">{money(channel.sales / 100)}</p>
                    <div className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true"><div className={cn("h-full rounded-full", bar)} style={{ width: `${share}%` }} /></div>
                    <p className="text-xs tabular-nums text-muted-foreground">{orderCount(channel.count)} · {share.toFixed(1)}% of sales</p>
                    {channel.timed > 0 && <p className="text-xs tabular-nums text-muted-foreground">Avg. time to settle {Math.round(channel.elapsed / channel.timed)} min</p>}
                  </div>
                );
              })}
            </div>
            {children}
          </>
        ) : <p className="text-sm text-muted-foreground">Select a sub-outlet in the sidebar to view its sales.</p>}
      </section>
    </Card>
  );
}
