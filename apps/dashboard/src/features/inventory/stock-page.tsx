import { Boxes, Clock } from "lucide-react";
import Link from "@outlett/api-client/router";

import { ListToolbar, Pagination, SortTh, type ListCtx } from "@/shared/ui/list-controls";
import { DataTable, EmptyState, PageHeader, StatCard, Td, Th } from "@/shared/ui/page-parts";
import { Badge } from "@ui/badge";
import { Button } from "@ui/button";
import { RecordLogsButton } from "@/shared/ui/record-logs";
import { CategoryFilter } from "./category-filter";
import { StockActions } from "./stock-actions";
import { IssueResponse } from "@/features/inventory/transfers";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@ui/card";
import { formatDateTime, formatINR, formatQty } from "@core/lib/format";
import { matchesSearch, paginate, sortRows, type ListSpec } from "@core/lib/list-params";
import { cn } from "@ui/utils";
import { can, inventoryItemWritePermission } from "@outlett/auth/permissions";

import { useParams } from "react-router";
import { DashboardData } from "@/shared/api/dashboard-data";
import type { StockData } from "@outlett/types/dashboard/outlet/inventory-stock";

const statusBadge = {
  OK: { label: "In stock", variant: "success" as const },
  LOW: { label: "Low", variant: "warning" as const },
  OUT: { label: "Out", variant: "destructive" as const },
};

const stockSpec = {
  sorts: ["name", "code", "onHand", "avgCost", "value"],
  defaultSort: "name",
  filters: { status: ["LOW", "OUT", "OK", "INACTIVE"] },
} as const satisfies ListSpec;

export default function StockPage() {
  const { outletSlug } = useParams();
  return <DashboardData<StockData> path={`outlet/${encodeURIComponent(outletSlug!)}/inventory/stock`}>{(payload) => <View payload={payload} />}</DashboardData>;
}

function View({ payload }: { payload: StockData }) {
  const { listed, subOutlet, sp, status, q, showCost, state, ctx, outletSlug, waitingForMe, outletStock } = payload;
  const everything = listed.filter((i) => subOutlet.outletStock || i.stocked);
  const kind = sp.kind === "PRODUCT" && subOutlet.productStock ? "PRODUCT" : "RAW_MATERIAL";
  const kindCounts = { RAW_MATERIAL: everything.filter((i) => i.kind === "RAW_MATERIAL").length, PRODUCT: everything.filter((i) => i.kind === "PRODUCT").length };
  const all = everything.filter((i) => i.kind === kind);
  const noun = kind === "PRODUCT" ? "product" : "raw material";
  const isProduct = kind === "PRODUCT";
  const canManageItems = can(ctx.role, inventoryItemWritePermission(kind));
  const canEdit = !ctx.isPlatformAdmin && can(ctx.role, "approval:approve");

  const categoryCounts = new Map<string, { id: string; name: string; count: number }>();
  for (const item of all) {
    const entry = categoryCounts.get(item.categoryId);
    if (entry) entry.count += 1;
    else categoryCounts.set(item.categoryId, { id: item.categoryId, name: item.category, count: 1 });
  }
  const categories = [...categoryCounts.values()].sort((a, b) => a.name.localeCompare(b.name));
  const category = !isProduct && typeof sp.category === "string" && categoryCounts.has(sp.category) ? sp.category : "";
  const byCategory = category ? all.filter((item) => item.categoryId === category) : all;
  const filteredRows = byCategory.filter((i) => (status === "ALL" || (status === "INACTIVE" ? !i.active : i.active && i.status === status)) && matchesSearch(q, i.name, i.code, i.category));
  const sorted = sortRows(filteredRows, { name: (i) => i.name, code: (i) => i.code, onHand: (i) => Number(i.qtyOnHand), avgCost: (i) => Number(i.avgCost), value: (i) => Number(i.value) }, state.sort, state.dir);
  const page = paginate(sorted, state.page, state.size);
  const rows = page.rows;
  const list: ListCtx = { state, spec: stockSpec, extra: { kind, ...(category ? { category } : {}) } };
  const active = all.filter((i) => i.active);
  const value = active.reduce((sum, i) => sum + Number(i.value), 0);
  const outCount = active.filter((item) => item.status === "OUT").length;
  const lowCount = active.filter((item) => item.status === "LOW").length;
  const categoryActive = byCategory.filter((item) => item.active);
  const filters = [
    { key: "ALL", label: "All", count: byCategory.length },
    { key: "LOW", label: "Low", count: categoryActive.filter((i) => i.status === "LOW").length },
    { key: "OUT", label: "Out of stock", count: categoryActive.filter((i) => i.status === "OUT").length },
    { key: "OK", label: "In stock", count: categoryActive.filter((i) => i.status === "OK").length },
    { key: "INACTIVE", label: "Inactive", count: byCategory.length - categoryActive.length },
  ];

  return (
    <>
      <PageHeader title="Stock" description={showCost ? `${subOutlet.name}: live on-hand quantity and value of ${noun}s, in their base unit at weighted average cost.` : `${subOutlet.name}: on-hand quantity of ${noun}s issued here, in their base unit.`} actions={canManageItems ? <Button asChild variant="outline"><Link href={`/outlet/${outletSlug}/inventory/${kind === "PRODUCT" ? "products" : "raw-materials"}`}>Manage {noun}s</Link></Button> : undefined} />

      {waitingForMe.length > 0 && (
        <Card className="mb-6 border-amber-200">
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Clock className="size-4 text-amber-600" />Waiting for you to accept</CardTitle>
            <CardDescription>Check the goods. Accept what arrived fine; reject anything wrong or damaged (with how much and why), and the store checks the return.</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="divide-y">
              {waitingForMe.map((t) => (
                <li key={t.id} className="flex flex-wrap items-start gap-4 py-3 first:pt-0 last:pb-0">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium"><span className="font-mono text-xs">{t.transfer_no}</span> · from {t.from_name}</p>
                    <p className="text-xs text-muted-foreground">Sent by {t.created_by_name} · {formatDateTime(t.created_at)}{t.note && ` · ${t.note}`}</p>
                    <ul className="mt-2 flex flex-wrap gap-1.5">
                      {t.lines.map((l) => <li key={l.name} className="rounded-md bg-muted px-2 py-0.5 text-xs"><span className="font-medium">{l.name}</span> · {formatQty(l.qty, l.unit)}</li>)}
                    </ul>
                  </div>
                  <RecordLogsButton outletSlug={outletSlug} kind="transfer" id={t.id} name={t.transfer_no} />
                  <IssueResponse outletSlug={outletSlug} transferId={t.id} transferNo={t.transfer_no} lines={t.lines} />
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      <div className={cn("mb-6 grid gap-4", showCost ? "sm:grid-cols-3" : "sm:grid-cols-2")}>
        <StatCard label={`Active ${noun}s`} value={String(active.length)} icon={Boxes} hint={isProduct ? undefined : `${categories.length} categories`} />
        {showCost && <StatCard label="Stock value" value={formatINR(value)} icon={Boxes} />}
        {isProduct
          ? <StatCard label="Out of stock" value={String(outCount)} icon={Boxes} tone={outCount > 0 ? "warning" : "success"} />
          : <StatCard label="Needs reorder" value={String(lowCount + outCount)} icon={Boxes} tone={lowCount + outCount > 0 ? "warning" : "success"} hint={`${outCount} out of stock`} />}
      </div>

      {subOutlet.productStock && (
        <div className="mb-4 inline-flex rounded-lg border bg-background p-1">
          {([["RAW_MATERIAL", "Raw materials"], ["PRODUCT", "Products"]] as const).map(([k, label]) => (
            <Link key={k} href={{ query: { kind: k } }} className={cn("rounded-md px-3 py-1.5 text-sm font-medium transition-colors", kind === k ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>
              {label} <span className="ml-1 opacity-70">{kindCounts[k]}</span>
            </Link>
          ))}
        </div>
      )}

      {all.length === 0 ? (
        <Card><CardContent className="p-5">
          {subOutlet.outletStock ? (
            <EmptyState icon={Boxes} title={`No ${noun}s yet`} description={`Add ${noun}s in the catalog to see them here.`}>
              {canManageItems && <Button asChild><Link href={`/outlet/${outletSlug}/inventory/${kind === "PRODUCT" ? "products" : "raw-materials"}`}>Go to {kind === "PRODUCT" ? "Products" : "Raw materials"}</Link></Button>}
            </EmptyState>
          ) : (
            <EmptyState icon={Boxes} title={`No ${noun}s issued yet`} description={`Purchases go to ${outletStock.name}. ${noun[0].toUpperCase()}${noun.slice(1)}s show up here once ${outletStock.name} issues them to ${subOutlet.name}.`} />
          )}
        </CardContent></Card>
      ) : (
        <Card>
          <CardContent className="p-5">
            <ListToolbar list={list} placeholder={isProduct ? "Search name or code" : "Search name, code or category"} chips={[{ key: "status", options: [{ value: "", label: "All", count: filters[0].count }, ...filters.slice(1).filter((f) => !isProduct || f.key !== "LOW").map((f) => ({ value: f.key, label: f.label, count: f.count }))] }]}>
              {!isProduct && <label className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                Category
                <CategoryFilter value={category} options={categories} />
              </label>}
            </ListToolbar>
            <DataTable>
              <thead>{isProduct
                ? <tr><SortTh list={list} column="name">Product</SortTh><SortTh list={list} column="onHand" className="text-right">Stock</SortTh>{showCost && <SortTh list={list} column="value" className="text-right">Amount</SortTh>}<Th>Status</Th><Th className="text-right">Actions</Th></tr>
                : <tr><SortTh list={list} column="name">Item</SortTh><Th>Category</Th><SortTh list={list} column="onHand" className="text-right">On hand</SortTh><Th className="text-right">Low stock alert</Th>{showCost && <SortTh list={list} column="avgCost" className="text-right">Avg cost / unit</SortTh>}{showCost && <SortTh list={list} column="value" className="text-right">Amount</SortTh>}<Th>Status</Th><Th className="text-right">Actions</Th></tr>}</thead>
              <tbody>
                {rows.length === 0 && <tr><Td colSpan={(isProduct ? 5 : 8) - (showCost ? 0 : isProduct ? 1 : 2)} className="py-10 text-center text-muted-foreground">No items match.</Td></tr>}
                {rows.map((item) => (
                  <tr key={`${subOutlet.id}:${item.id}`} className={cn("group", !item.active && "opacity-55")}>
                    <Td><p className="font-medium">{item.name}</p><p className="font-mono text-xs text-muted-foreground">{item.code}</p></Td>
                    {!isProduct && <Td className="text-muted-foreground">{item.category}</Td>}
                    <Td className="text-right font-medium tabular-nums">{formatQty(item.qtyOnHand, item.baseUnit)}</Td>
                    {!isProduct && <Td className="text-right tabular-nums text-muted-foreground">{Number(item.lowStockAlert) > 0 ? formatQty(item.lowStockAlert, item.baseUnit) : "Off"}</Td>}
                    {!isProduct && showCost && <Td className="text-right tabular-nums text-muted-foreground">{formatINR(item.avgCost, true)} <span className="text-xs">/ {item.baseUnit}</span></Td>}
                    {showCost && <Td className="text-right tabular-nums">{formatINR(item.value, isProduct)}</Td>}
                    <Td>{item.active ? <Badge variant={statusBadge[item.status].variant}>{statusBadge[item.status].label}</Badge> : <Badge variant="outline">Inactive</Badge>}</Td>
                    <Td><StockActions outletSlug={outletSlug} subOutletId={subOutlet.id} item={item} canEdit={canEdit} isOutletStore={subOutlet.outletStock} /></Td>
                  </tr>
                ))}
              </tbody>
            </DataTable>
            <Pagination list={list} page={page} noun={`${noun}s`} />
          </CardContent>
        </Card>
      )}
    </>
  );
}
