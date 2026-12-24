import { Package } from "lucide-react";

import { ItemForm } from "@/features/inventory/forms";
import { FormPanel } from "@/shared/ui/form-parts";
import { CategoryFilter } from "@/features/inventory/category-filter";
import { ListToolbar, Pagination, type ListCtx } from "@/shared/ui/list-controls";
import { ItemsTable } from "@/features/inventory/items-table";
import { EmptyState, PageHeader } from "@/shared/ui/page-parts";
import { Card, CardContent } from "@ui/card";
import { matchesSearch, paginate, sortRows, type ListSpec } from "@core/lib/list-params";
import { can, inventoryItemWritePermission } from "@outlett/auth/permissions";

import { useParams } from "react-router";
import { DashboardData } from "@/shared/api/dashboard-data";
import type { ItemCatalogData } from "@outlett/types/dashboard/outlet/inventory-item-catalog";

const catalogSpec = {
  sorts: ["code", "name", "category", "unit", "alert", "par", "onHand", "value", "status"],
  defaultSort: "code",
  filters: { state: ["active", "inactive"] },
} as const satisfies ListSpec;

export type CatalogKind = "RAW_MATERIAL" | "PRODUCT";

export function ItemCatalogPage({ kind }: { kind: CatalogKind }) {
  const { outletSlug } = useParams();
  return <DashboardData<ItemCatalogData> path={`outlet/${encodeURIComponent(outletSlug!)}/inventory/${kind === "PRODUCT" ? "products" : "raw-materials"}`}>{(payload) => <View payload={payload} />}</DashboardData>;
}

function View({ payload }: { payload: ItemCatalogData }) {
  const { ctx, access, categoryRows, unitRows, all, category, state, q, kind, c, outletSlug } = payload;
  const canWrite = !ctx.isPlatformAdmin && can(access.role, inventoryItemWritePermission(kind));

  const categories = categoryRows.map((c) => ({ id: c.id, name: c.name }));
  const units = unitRows.map((u) => ({ id: u.id, symbol: u.symbol, name: u.name }));
  const filtered = all.filter((i) => (!category || i.categoryId === category) && (!state.filters.state || (state.filters.state === "active") === i.active) && matchesSearch(q, i.name, i.code, kind === "PRODUCT" ? "" : i.category, i.baseUnit));
  const sorted = sortRows(filtered, { code: (i) => i.code, name: (i) => i.name, category: (i) => i.category, unit: (i) => i.baseUnit, alert: (i) => Number(i.lowStockAlert), par: (i) => (i.parLevel ? Number(i.parLevel) : null), onHand: (i) => Number(i.qtyOnHand ?? 0), value: (i) => Number(i.value ?? 0), status: (i) => (i.active ? 0 : 1) }, state.sort, state.dir);
  const page = paginate(sorted, state.page, state.size);
  const list: ListCtx = { state, spec: catalogSpec, extra: category ? { category } : {} };
  const codeRe = new RegExp(`^${c.prefix}(\\d+)$`);
  const highest = Math.max(0, ...all.map((i) => Number(codeRe.exec(i.code)?.[1] ?? 0)));
  const nextCode = `${c.prefix}${String(highest + 1).padStart(3, "0")}`;
  const form = <FormPanel title={`New ${c.singular}`} description={`The code is assigned automatically. Stock starts at zero. Use Edit stock on the Stock tab in ${kind === "PRODUCT" ? "this sub-outlet" : "Outlet Store"} to set the quantity.`} buttonLabel={all.length ? `New ${c.singular}` : `Add first ${c.singular}`}><ItemForm kind={kind} outletSlug={outletSlug} categories={categories} units={units} nextCode={nextCode} /></FormPanel>;

  return (
    <>
      <PageHeader title={c.plural} description={kind === "PRODUCT" ? `${c.blurb} Shared by every sub-outlet.` : `The ${c.blurb}, shared by every sub-outlet: code, name, category, base unit, low stock alert and par level. New stock enters Outlet Store and reaches a sub-outlet when it is issued. Quantities on hand live on the Stock page.`} />
      {canWrite && all.length > 0 && <div className="mb-6">{form}</div>}

      {all.length === 0 ? (
        <Card><CardContent className="p-5">
          <EmptyState icon={Package} title={`No ${c.plural.toLowerCase()} yet`} description={kind === "PRODUCT" ? "Add the finished goods you keep in stock." : "Add the ingredients and supplies you stock."}>{canWrite && form}</EmptyState>
        </CardContent></Card>
      ) : (
        <Card>
          <CardContent className="p-5">
            <ListToolbar list={list} placeholder={kind === "PRODUCT" ? "Search code, name or unit" : "Search code, name, category or unit"} chips={[{ key: "state", title: "Status", options: [{ value: "", label: "All", count: all.length }, { value: "active", label: "Active", count: all.filter((i) => i.active).length }, { value: "inactive", label: "Inactive", count: all.filter((i) => !i.active).length }] }]}>
              {kind !== "PRODUCT" && (
                <label className="flex items-center gap-2 text-xs text-muted-foreground">
                  Category
                  <CategoryFilter list={list} value={category} options={categoryRows.filter((c) => c.itemCount > 0).map((c) => ({ id: c.id, name: c.name, count: c.itemCount }))} />
                </label>
              )}
            </ListToolbar>
            <ItemsTable products={kind === "PRODUCT"} label={c.plural.toLowerCase()} outletSlug={outletSlug} rows={page.rows} list={list} categories={categories} units={units} canWrite={canWrite} />
            <Pagination list={list} page={page} noun={c.plural.toLowerCase()} />
          </CardContent>
        </Card>
      )}
    </>
  );
}
