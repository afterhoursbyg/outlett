import { AlertTriangle, CheckCircle2, Hourglass, Lightbulb, PackageX } from "lucide-react";
import Link from "@outlett/api-client/router";

import { FlowChart, PieChart, RankedBars, TrendAreaChart } from "@/components/shared/charts";
import { Badge } from "@ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@ui/card";
import { formatINR, formatQty } from "@core/lib/format";
import { cn } from "@ui/utils";
import type { InventoryInsights } from "@outlett/types/inventory-insights";

const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

type Insight = { icon: typeof Lightbulb; tone: "good" | "warn" | "info"; text: React.ReactNode };

/** Plain-language observations computed from the same figures as the charts. */
function buildInsights(d: InventoryInsights): Insight[] {
  const out: Insight[] = [];
  const w = Number(d.wastage30);
  const p = Number(d.purchases30);
  if (w > 0) {
    const share = pct(w, p);
    out.push({ icon: AlertTriangle, tone: share >= 5 ? "warn" : "good", text: <>Wastage in the last 30 days is <b>{formatINR(w)}</b>{p > 0 ? <>, <b>{share}%</b> of purchases</> : null}{share >= 5 ? ". Worth checking storage and order sizes." : "."}</> });
  } else if (p > 0) {
    out.push({ icon: CheckCircle2, tone: "good", text: <>No wastage logged in the last 30 days.</> });
  }
  const soon = d.attention.filter((a) => a.status === "soon");
  if (soon.length > 0) {
    out.push({ icon: Hourglass, tone: "warn", text: <><b>{soon.map((a) => a.name).slice(0, 3).join(", ")}</b> {soon.length === 1 ? "has" : "have"} under 3 days of stock at the current rate of use.</> });
  }
  if (d.idle.count > 0) {
    out.push({ icon: PackageX, tone: "info", text: <><b>{d.idle.count}</b> raw material{d.idle.count === 1 ? "" : "s"} worth <b>{formatINR(d.idle.value)}</b> {d.idle.count === 1 ? "has" : "have"} not been used in 14 days{d.idle.names.length ? <> ({d.idle.names.join(", ")})</> : null}.</> });
  }
  if (out.length === 0) out.push({ icon: Lightbulb, tone: "info", text: <>Record purchases and transfers to see trends here.</> });
  return out;
}

const insightTone = { good: "bg-emerald-50 text-emerald-700", warn: "bg-amber-50 text-amber-700", info: "bg-secondary text-primary" };

function HealthBar({ health }: { health: InventoryInsights["health"] }) {
  const total = health.inStock + health.low + health.out;
  const parts = [
    { key: "inStock", label: "In stock", value: health.inStock, bar: "bg-emerald-500", icon: CheckCircle2, text: "text-emerald-700" },
    { key: "low", label: "Low", value: health.low, bar: "bg-amber-500", icon: AlertTriangle, text: "text-amber-700" },
    { key: "out", label: "Out of stock", value: health.out, bar: "bg-red-500", icon: PackageX, text: "text-red-600" },
  ];
  if (total === 0) return <p className="py-8 text-center text-sm text-muted-foreground">No active raw materials yet.</p>;
  return (
    <div>
      <p className="text-3xl font-semibold tracking-tight tabular-nums">{pct(health.inStock, total)}%</p>
      <p className="text-sm text-muted-foreground">of {total} raw materials are above their low stock alert</p>
      <div className="mt-4 flex h-3 gap-[2px] overflow-hidden rounded-full" role="img" aria-label={parts.map((p) => `${p.label} ${p.value}`).join(", ")}>
        {parts.filter((p) => p.value > 0).map((p) => <div key={p.key} className={cn("h-full first:rounded-l-full last:rounded-r-full", p.bar)} style={{ flexGrow: p.value }} title={`${p.label}: ${p.value}`} />)}
      </div>
      <ul className="mt-4 space-y-2">
        {parts.map(({ key, label, value, bar, icon: Icon, text }) => (
          <li key={key} className="flex items-center gap-2 text-sm">
            <span className={cn("size-2.5 rounded-sm", bar)} />
            <Icon className={cn("size-4", text)} />
            <span className="flex-1">{label}</span>
            <span className="font-medium tabular-nums">{value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const statusBadge = {
  out: <Badge variant="outline" className="border-red-200 bg-red-50 text-red-700">Out</Badge>,
  low: <Badge variant="outline" className="border-amber-200 bg-amber-50 text-amber-800">Low</Badge>,
  soon: <Badge variant="outline" className="border-sky-200 bg-sky-50 text-sky-800">Runs out soon</Badge>,
};

export function InventoryInsightsPanel({ insights: d, base }: { insights: InventoryInsights; base: string }) {
  const insights = buildInsights(d);
  const outTotal = d.outflowByKind.reduce((s, r) => s + Number(r.value), 0);
  // Raw material stock grouped by category, largest first.
  const categories = (Object.entries(Object.groupBy(d.byItem, (i) => i.category)) as [string, typeof d.byItem][])
    .map(([name, items]) => ({ name, items, value: items.reduce((s, i) => s + Number(i.value), 0).toFixed(2) }))
    .sort((a, b) => Number(b.value) - Number(a.value));

  return (
    <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-3">
      <Card className="xl:col-span-2">
        <CardHeader><CardTitle>Stock value trend</CardTitle><CardDescription>End-of-day value over the last 30 days, at cost.</CardDescription></CardHeader>
        <CardContent><TrendAreaChart data={d.valueTrend} /></CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Stock health</CardTitle><CardDescription>Active raw materials by stock level.</CardDescription></CardHeader>
        <CardContent><HealthBar health={d.health} /></CardContent>
      </Card>

      <Card className="xl:col-span-2">
        <CardHeader><CardTitle>Stock in and out</CardTitle><CardDescription>Value received (purchases, transfers in) against value used, sent or wasted, last 14 days.</CardDescription></CardHeader>
        <CardContent><FlowChart data={d.flow} /></CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Where stock went</CardTitle><CardDescription>Last 30 days · {formatINR(outTotal)} in total.</CardDescription></CardHeader>
        <CardContent><RankedBars rows={d.outflowByKind.map((r) => ({ ...r, hint: `${pct(Number(r.value), outTotal)}%` }))} empty="Nothing has left stock in 30 days." /></CardContent>
      </Card>

      {categories.length > 0 && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:col-span-3">
          {categories.map((c) => (
            <Card key={c.name}>
              <CardHeader><CardTitle>{c.name}</CardTitle><CardDescription>{c.items.length} raw material{c.items.length === 1 ? "" : "s"} · {formatINR(c.value)} in stock</CardDescription></CardHeader>
              <CardContent><PieChart rows={c.items} empty="Nothing in stock." /></CardContent>
            </Card>
          ))}
        </div>
      )}

      <Card className="xl:col-span-3">
        <CardHeader><CardTitle className="flex items-center gap-2"><Lightbulb className="size-4 text-primary" />Insights</CardTitle></CardHeader>
        <CardContent>
          <ul className="space-y-3">
            {insights.map(({ icon: Icon, tone, text }, i) => (
              <li key={i} className="flex gap-3 text-sm leading-6">
                <span className={cn("mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg", insightTone[tone])}><Icon className="size-4" /></span>
                <p className="[&_b]:font-semibold [&_b]:text-foreground text-muted-foreground">{text}</p>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      <Card className="xl:col-span-3">
        <CardHeader className="flex-row items-start justify-between gap-4">
          <div><CardTitle>Stock that needs attention</CardTitle><CardDescription>Out of stock, at or below the low stock alert, or under 3 days of cover at the last 14 days&apos; rate of use.</CardDescription></div>
          <Link href={`${base}/inventory/stock`} className="shrink-0 text-sm font-medium text-primary hover:underline">Open stock</Link>
        </CardHeader>
        <CardContent>
          {d.attention.length === 0 ? (
            <p className="flex items-center gap-2 rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800"><CheckCircle2 className="size-4" />Everything is above its alert level with at least 3 days of cover.</p>
          ) : (
            <div className="-mx-5 overflow-x-auto px-5">
              <table className="max-lg:[&_td:not([colspan])]:whitespace-nowrap max-lg:[&_th]:whitespace-nowrap w-full min-w-[640px] text-sm">
                <thead className="text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <tr><th className="pb-2.5 pr-3 font-medium">Raw material</th><th className="pb-2.5 pr-3 font-medium">Status</th><th className="w-[32%] pb-2.5 pr-3 font-medium">On hand vs alert</th><th className="pb-2.5 pr-3 text-right font-medium">Daily use</th><th className="pb-2.5 text-right font-medium">Days of cover</th></tr>
                </thead>
                <tbody>
                  {d.attention.map((a) => {
                    const target = Math.max(Number(a.par ?? 0), Number(a.alert) * 2, Number(a.qty), 1);
                    return (
                      <tr key={a.id} className="border-t">
                        <td className="py-3 pr-3"><p className="font-medium">{a.name}</p><p className="font-mono text-xs text-muted-foreground">{a.code}</p></td>
                        <td className="py-3 pr-3">{statusBadge[a.status]}</td>
                        <td className="py-3 pr-3">
                          <div className="relative h-2 rounded-full bg-muted">
                            <div className={cn("h-2 rounded-full", a.status === "out" ? "bg-red-500" : a.status === "low" ? "bg-amber-500" : "bg-primary")} style={{ width: `${Math.min((Number(a.qty) / target) * 100, 100)}%` }} />
                            {Number(a.alert) > 0 && <span className="absolute -top-1 h-4 w-0.5 rounded bg-foreground/60" style={{ left: `${Math.min((Number(a.alert) / target) * 100, 100)}%` }} title={`Alert at ${formatQty(a.alert, a.unit)}`} />}
                          </div>
                          <p className="mt-1.5 text-xs text-muted-foreground tabular-nums">{formatQty(a.qty, a.unit)} on hand{Number(a.alert) > 0 ? ` · alert ${formatQty(a.alert, a.unit)}` : ""}</p>
                        </td>
                        <td className="py-3 pr-3 text-right tabular-nums text-muted-foreground">{Number(a.dailyUse) > 0 ? formatQty(a.dailyUse, a.unit) : "—"}</td>
                        <td className={cn("py-3 text-right font-medium tabular-nums", a.daysCover !== null && a.daysCover < 3 && "text-amber-700")}>{a.daysCover === null ? "—" : a.daysCover < 1 ? "< 1 day" : `${a.daysCover.toFixed(1)} days`}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
