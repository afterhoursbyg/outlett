import { FormSelect } from "@ui/form-field";
import { QueryForm } from "@/shared/ui/query-form";
import { FileBarChart } from "lucide-react";

import { ListToolbar, Pagination, SortTh, type ListCtx } from "@/shared/ui/list-controls";
import { DataTable, EmptyState, PageHeader, Td, Th } from "@/shared/ui/page-parts";
import { Button } from "@ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@ui/card";
import { Input } from "@ui/input";
import { formatDate, formatINR, formatQty, humanize } from "@core/lib/format";

import { cn } from "@ui/utils";

import { ledgerSpec, movementTypes } from "@core/lib/reports-list";
import { useParams } from "react-router";
import { DashboardData } from "@/shared/api/dashboard-data";
import type { ReportsData } from "@outlett/types/dashboard/outlet/inventory-reports";

export default function ReportsPage() {
  const { outletSlug } = useParams();
  return <DashboardData<ReportsData> path={`outlet/${encodeURIComponent(outletSlug!)}/inventory/reports`}>{(payload) => <View payload={payload} />}</DashboardData>;
}

function View({ payload }: { payload: ReportsData }) {
  const { state, from, to, type, summary, ledger } = payload;
  const list: ListCtx = { state, spec: ledgerSpec, extra: { from, to, ...(type ? { type } : {}) } };
  const net = summary.reduce((s, r) => s + Number(r.value), 0);

  return (
    <>
      <PageHeader title="Reports" description="Every number traces back to a ledger movement. Filter by business date and movement type." />
      <Card className="mb-6">
        <CardContent className="p-5">
          <QueryForm className="flex flex-wrap items-end gap-3">
            <label className="text-sm font-medium">From<Input type="date" name="from" defaultValue={from} className="mt-1.5" /></label>
            <label className="text-sm font-medium">To<Input type="date" name="to" defaultValue={to} className="mt-1.5" /></label>
            <label className="text-sm font-medium">Type
              <FormSelect name="type" defaultValue={type ?? ""} className="mt-1.5 h-9 rounded-lg border border-input bg-background px-3 text-sm">
                <option value="">All Movements</option>
              {movementTypes.map((t) => <option key={t} value={t}>{humanize(t)}</option>)}
              </FormSelect>
            </label>
            <Button type="submit">Apply</Button>
          </QueryForm>
        </CardContent>
      </Card>

      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {summary.map((r) => (
          <div key={r.type} className="rounded-xl border bg-card p-4 shadow-sm">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{humanize(r.type)}</p>
            <p className={cn("mt-1 text-xl font-semibold tabular-nums", Number(r.value) < 0 && "text-red-600")}>{formatINR(r.value)}</p>
            <p className="text-xs text-muted-foreground">{r.movements} movements</p>
          </div>
        ))}
        {summary.length > 0 && (
          <div className="rounded-xl border border-primary/30 bg-secondary p-4">
            <p className="text-xs font-medium uppercase tracking-wide text-secondary-foreground">Net stock change</p>
            <p className="mt-1 text-xl font-semibold tabular-nums">{formatINR(net)}</p>
            <p className="text-xs text-muted-foreground">{formatDate(from)} – {formatDate(to)}</p>
          </div>
        )}
      </div>

      <Card>
        <CardHeader><CardTitle>Movement ledger</CardTitle><CardDescription>Append-only. Corrections are new movements that reverse the original. Search, sort and page through every movement in the range.</CardDescription></CardHeader>
        <CardContent>
          {ledger.total === 0 && !state.q ? <EmptyState icon={FileBarChart} title="No movements in this range" description="Try a wider date range or a different type." /> : (
            <>
            <ListToolbar list={list} placeholder="Search item, person or transfer no." />
            <DataTable>
              <thead><tr><SortTh list={list} column="date">Date</SortTh><SortTh list={list} column="type">Type</SortTh><SortTh list={list} column="item">Item</SortTh><SortTh list={list} column="qty" className="text-right">Qty</SortTh><SortTh list={list} column="cost" className="text-right">Unit cost</SortTh><SortTh list={list} column="value" className="text-right">Value</SortTh><Th>Transferred to</Th><Th>Source</Th><Th>By</Th></tr></thead>
              <tbody>
                {ledger.rows.length === 0 && <tr><Td colSpan={9} className="py-10 text-center text-muted-foreground">No movements match.</Td></tr>}
                {ledger.rows.map((m) => (
                  <tr key={m.id} className="group">
                    <Td className="whitespace-nowrap text-muted-foreground">{formatDate(m.occurred_on)}</Td>
                    <Td className="whitespace-nowrap">{humanize(m.type)}</Td>
                    <Td><p className="font-medium">{m.item_name}</p><p className="font-mono text-xs text-muted-foreground">{m.item_code}</p></Td>
                    <Td className={cn("text-right tabular-nums", Number(m.qty_base) < 0 ? "text-red-600" : "text-emerald-700")}>{Number(m.qty_base) > 0 ? "+" : ""}{formatQty(m.qty_base, m.base_unit)}</Td>
                    <Td className="text-right tabular-nums text-muted-foreground">{formatINR(m.unit_cost, true)}</Td>
                    <Td className="text-right tabular-nums">{formatINR(m.value, true)}</Td>
                    <Td className="text-sm">
                      {m.transfer_no ? (
                        <>
                          {m.type === "TRANSFER_IN" ? <span className="text-muted-foreground">from {m.from_name}</span>
                            : m.type === "TRANSIT_RETURN" ? <span className="text-muted-foreground">returned by {m.to_name}</span>
                            : m.transfer_type === "KITCHEN" ? <span className="font-medium">Kitchen</span>
                            : <span className="font-medium">{m.to_name}</span>}
                          <p className="font-mono text-xs text-muted-foreground">{m.transfer_no}</p>
                        </>
                      ) : <span className="text-muted-foreground">—</span>}
                    </Td>
                    <Td className="text-xs text-muted-foreground">{humanize(m.source_type)}</Td>
                    <Td className="text-muted-foreground">{m.user_name}</Td>
                  </tr>
                ))}
              </tbody>
            </DataTable>
            <Pagination list={list} page={ledger} noun="movements" />
            </>
          )}
        </CardContent>
      </Card>
    </>
  );
}
