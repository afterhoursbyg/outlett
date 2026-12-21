import { RecordLogsButton } from "@/shared/ui/record-logs";
import { QueryForm } from "@/shared/ui/query-form";
import { DataTable } from "@ui/data-table";
import { CalendarCheck, ChevronLeft, ChevronRight, Lock } from "lucide-react";
import Link from "@outlett/api-client/router";

import { CloseDayControls } from "@/features/inventory/closing";
import { PageHeader, StatCard } from "@/shared/ui/page-parts";
import { Badge } from "@ui/badge";
import { Button } from "@ui/button";
import { Tooltip } from "@ui/tooltip";
import { Card, CardContent } from "@ui/card";
import { Input } from "@ui/input";
import { formatDate, formatINR, formatQty } from "@core/lib/format";
import { cn } from "@ui/utils";
import { can } from "@outlett/auth/permissions";

import { useParams } from "react-router";
import { DashboardData } from "@/shared/api/dashboard-data";
import type { ClosingData } from "@outlett/types/dashboard/outlet/inventory-closing";

function shift(date: string, days: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

type Col = { key: "opening" | "purchases" | "issues" | "transfers_in" | "transfers_out" | "wastage" | "usage" | "other"; label: string; sign?: string };

const storeCols: Col[] = [
  { key: "opening", label: "Opening" },
  { key: "purchases", label: "Purchased", sign: "+" },
  { key: "issues", label: "Issues", sign: "−" },
  { key: "wastage", label: "Wastage", sign: "−" },
  { key: "usage", label: "Usage", sign: "−" },
  { key: "other", label: "Other ±", sign: "±" },
];

const subOutletCols: Col[] = [
  { key: "opening", label: "Opening" },
  { key: "issues", label: "Issues", sign: "+" },
  { key: "transfers_in", label: "Transfer in", sign: "+" },
  { key: "transfers_out", label: "Transfer out", sign: "−" },
  { key: "wastage", label: "Wastage", sign: "−" },
  { key: "usage", label: "Usage", sign: "−" },
  { key: "other", label: "Other ±", sign: "±" },
];

const inflow = (store: boolean, key: Col["key"]) => key === "purchases" || key === "transfers_in" || (key === "issues" && !store);

export default function ClosingPage() {
  const { outletSlug } = useParams();
  return <DashboardData<ClosingData> path={`outlet/${encodeURIComponent(outletSlug!)}/inventory/closing`}>{(payload) => <View payload={payload} />}</DashboardData>;
}

function View({ payload }: { payload: ClosingData }) {
  const { subOutlet, sp, register, outletSlug, date, ctx, access, today } = payload;
  const store = subOutlet.outletStock;
  const cols = store ? storeCols : subOutletCols;
  const showAll = sp.all === "1";
  const rows = showAll ? register.rows : register.rows.filter((r) => cols.some((c) => Number(r[c.key]) !== 0) || Number(r.closing) !== 0);
  const moved = register.rows.filter((r) => cols.slice(1).some((c) => Number(r[c.key]) !== 0)).length;
  const closingValue = register.rows.reduce((s, r) => s + Number(r.closing_value), 0);

  return (
    <>
      <PageHeader
        title="Daily closing"
        description={`${subOutlet.name}: closing is worked out automatically from every entry. Tomorrow's opening is today's closing.`}
        actions={<div className="flex items-start gap-2"><RecordLogsButton outletSlug={outletSlug} kind="closing" id={subOutlet.id} name={subOutlet.name} /><CloseDayControls outletSlug={outletSlug} date={date} subOutletName={subOutlet.name} closed={register.closed} canClose={!ctx.isPlatformAdmin && can(access.role, "closing:submit")} canReopen={!ctx.isPlatformAdmin && can(access.role, "closing:unlock")} /></div>}
      />

      <Card className="mb-6">
        <CardContent className="flex flex-wrap items-center gap-3 p-4">
          <Tooltip content="Previous day"><Button asChild variant="outline" size="icon"><Link href={{ query: { date: shift(date, -1) } }} aria-label="Previous day"><ChevronLeft /></Link></Button></Tooltip>
          <QueryForm className="flex items-center gap-2">
            <Input type="date" name="date" defaultValue={date} max={today} className="w-44" />
            <Button type="submit" variant="secondary">Go</Button>
          </QueryForm>
          {date < today && <Tooltip content="Next day"><Button asChild variant="outline" size="icon"><Link href={{ query: { date: shift(date, 1) } }} aria-label="Next day"><ChevronRight /></Link></Button></Tooltip>}
          {date !== today && <Button asChild variant="ghost" size="sm"><Link href="?">Today</Link></Button>}
          <div className="ml-auto flex items-center gap-2 text-sm">
            {register.closed ? <Badge variant="success"><Lock className="mr-1 size-3" />Closed</Badge> : <Badge variant="warning">Open</Badge>}
            <span className="text-muted-foreground">{register.lockedThrough ? `Closed through ${formatDate(register.lockedThrough)}` : "No day closed yet"}</span>
          </div>
        </CardContent>
      </Card>

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard label="Date" value={formatDate(date)} icon={CalendarCheck} hint={date === today ? "Today, still changing until closed" : undefined} />
        <StatCard label="Items that moved" value={String(moved)} icon={CalendarCheck} />
        <StatCard label="Closing stock value" value={formatINR(closingValue)} icon={CalendarCheck} hint="At current average cost" />
      </div>

      <Card>
        <CardContent className="p-5">
          <div className="mb-3 flex items-center justify-between gap-3 text-sm">
            <p className="text-muted-foreground">{store ? "Closing = Opening + Purchased − Issues − Wastage − Usage ± Other" : "Closing = Opening + Issues + Transfer in − Transfer out − Wastage − Usage ± Other"} <span className="text-xs">(Other includes opening entries and stock adjustments)</span></p>
            <Link className="font-medium text-primary hover:underline" href={{ query: { date, ...(showAll ? {} : { all: "1" }) } }}>{showAll ? "Hide items with no stock" : "Show all items"}</Link>
          </div>
          <DataTable tableClassName="min-w-[900px]">
              <thead>
                <tr className="text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="border-b pb-2.5 pr-3 text-left font-medium">Item</th>
                  {cols.map((c) => <th key={c.key} className="border-b pb-2.5 pr-3 text-right font-medium">{c.label}</th>)}
                  <th className="border-b bg-secondary/60 px-3 pb-2.5 text-right font-medium text-secondary-foreground">Closing</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 && <tr><td colSpan={cols.length + 2} className="py-10 text-center text-muted-foreground">No stock in {subOutlet.name} on this day.</td></tr>}
                {rows.map((r) => (
                  <tr key={r.item_id} className="border-b last:border-0">
                    <td className="py-2.5 pr-3"><p className="font-medium">{r.name}</p><p className="font-mono text-xs text-muted-foreground">{r.code}</p></td>
                    {cols.map((c) => {
                      const v = Number(r[c.key]);
                      return <td key={c.key} className={cn("py-2.5 pr-3 text-right tabular-nums", v === 0 ? "text-muted-foreground/50" : c.key === "opening" ? "" : inflow(store, c.key) ? "text-emerald-700" : c.key === "other" ? (v > 0 ? "text-emerald-700" : "text-red-600") : "text-red-600")}>{v === 0 ? "—" : formatQty(v, r.unit)}</td>;
                    })}
                    <td className="bg-secondary/40 px-3 py-2.5 text-right font-semibold tabular-nums">{formatQty(r.closing, r.unit)}</td>
                  </tr>
                ))}
              </tbody>
            </DataTable>
        </CardContent>
      </Card>
    </>
  );
}
