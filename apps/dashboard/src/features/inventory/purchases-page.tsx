import { Form } from "@ui/form";
import { ShoppingCart } from "lucide-react";
import Link from "@outlett/api-client/router";

import { PurchaseForm } from "@/features/inventory/forms";
import { FormPanel } from "@/shared/ui/form-parts";
import { ListToolbar, Pagination, SortTh, type ListCtx } from "@/shared/ui/list-controls";
import { PurchaseDayActions } from "@/features/inventory/purchase-day";
import { DataTable, EmptyState, PageHeader, StatCard, Td, Th } from "@/shared/ui/page-parts";
import { Button } from "@ui/button";
import { Card, CardContent } from "@ui/card";
import { formatDate, formatINR } from "@core/lib/format";

import { can } from "@outlett/auth/permissions";

import { purchaseSpec } from "@core/lib/purchases-list";

import { selectSubOutletAction } from "./api";
import { useParams } from "react-router";
import { DashboardData } from "@/shared/api/dashboard-data";
import type { PurchasesData } from "@outlett/types/dashboard/outlet/inventory-purchases";

export default function PurchasesPage() {
  const { outletSlug } = useParams();
  return <DashboardData<PurchasesData> path={`outlet/${encodeURIComponent(outletSlug!)}/inventory/purchases`}>{(payload) => <View payload={payload} />}</DashboardData>;
}

function View({ payload }: { payload: PurchasesData }) {
  const { archive, ctx, access, items, state, outletSlug, today, subOutlets, receivers, outletStock, archives, canWrite, month, page } = payload;
  const canEdit = !archive && !ctx.isPlatformAdmin && can(access.role, "purchase:edit");
  const itemOptions = items.filter((i) => i.kind === "RAW_MATERIAL").map((i) => ({ kind: i.kind, id: i.id, name: i.name, code: i.code, baseUnitId: i.baseUnitId, baseUnit: i.baseUnit, avgCost: i.avgCost }));
  const list: ListCtx = { state, spec: purchaseSpec, extra: archive ? { archive: archive.id } : undefined };
  const filtered = !!state.q || !!state.filters.period;
  const form = (
    <FormPanel title="Record purchase" description={itemOptions.length > 0 ? "Enter the quantity and total price paid for each item." : "The Outlet Store catalog is empty. Add an item before recording the first purchase."} buttonLabel="Record purchase">
      {itemOptions.length > 0 ? (
        <PurchaseForm outletSlug={outletSlug} today={today} items={itemOptions} destinations={can(access.role, "transfer:send") ? subOutlets.filter((s) => !s.outletStock).map((s) => ({ id: s.id, name: s.name })) : []} receivers={receivers} />
      ) : can(access.role, "inventory:catalog:write") ? (
        <Form onSubmit={async () => {
          const result = await selectSubOutletAction(outletSlug, outletStock.id);
          if (result.ok) window.location.assign(`/outlet/${outletSlug}/inventory/raw-materials`);
        }}>
          <Button type="submit">Open Outlet Store catalog</Button>
        </Form>
      ) : (
        <p className="text-sm text-muted-foreground">Ask an owner or manager to add an item to the Outlet Store catalog.</p>
      )}
    </FormPanel>
  );

  return (
    <>
      <PageHeader title="Outlet purchases" description={`Purchases for ${access.outletName} (${access.outletCode}) go into Outlet Store. Issue the stock to sub-outlets from Transfers.`} />
      {archives.length > 0 && (
        <nav aria-label="Purchase records" className="mb-6 flex flex-wrap gap-3 text-sm">
          <Link href="?" aria-current={!archive ? "page" : undefined} className="underline underline-offset-4">Outlet purchases</Link>
          {archives.map((location) => (
            <Link key={location.id} href={`?archive=${location.id}`} aria-current={archive?.id === location.id ? "page" : undefined} className="underline underline-offset-4">
              {location.name} archive
            </Link>
          ))}
        </nav>
      )}
      {canWrite && <div className="mb-6">{form}</div>}
      <div className="mb-6 grid gap-4 sm:grid-cols-1 max-w-sm">
        <StatCard label="This month" value={formatINR(month.total)} icon={ShoppingCart} hint={`${month.days} purchase day${month.days === 1 ? "" : "s"}`} />
      </div>
      <Card>
        <CardContent className="p-5">
          {page.total === 0 && !filtered ? <EmptyState icon={ShoppingCart} title="No purchases yet" description="Posted purchases will appear here." /> : (
            <>
              <ListToolbar list={list} placeholder="Search item, person or date" chips={[{ key: "period", options: [{ value: "", label: "All Time" }, { value: "month", label: "This month" }, { value: "last-month", label: "Last month" }, { value: "90d", label: "Last 90 days" }] }]} />
              <DataTable>
                <thead><tr><SortTh list={list} column="date">Date</SortTh><Th>Created by</Th><SortTh list={list} column="items" className="text-right">Items</SortTh><SortTh list={list} column="total" className="text-right">Total</SortTh><Th className="text-right">Actions</Th></tr></thead>
                <tbody>
                  {page.rows.length === 0 && <tr><Td colSpan={5} className="py-10 text-center text-muted-foreground">No purchases match. <Link className="underline" href="?">Clear filters</Link></Td></tr>}
                  {page.rows.map((d) => (
                    <tr key={d.date} className="group">
                      <Td className="whitespace-nowrap font-medium">{formatDate(d.date)}</Td>
                      <Td className="text-muted-foreground">{d.createdBy}</Td>
                      <Td className="text-right tabular-nums">{d.items}</Td>
                      <Td className="text-right font-medium tabular-nums">{formatINR(d.total, true)}</Td>
                      <Td className="text-right"><PurchaseDayActions outletSlug={outletSlug} date={d.date} canEdit={canEdit} items={itemOptions} archiveId={archive?.id} /></Td>
                    </tr>
                  ))}
                </tbody>
              </DataTable>
              <Pagination list={list} page={page} noun="purchase days" />
            </>
          )}
        </CardContent>
      </Card>
    </>
  );
}
