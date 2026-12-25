import { formatINR } from "@core/lib/format";
import { matchesSearch, paginate, parseList, sortRows, type ListSpec } from "@core/lib/list-params";
import { BookOpen } from "lucide-react";
import Link from "@outlett/api-client/router";

import { ListToolbar, Pagination, SortTh } from "@/shared/ui/list-controls";
import { DataTable, EmptyState, PageHeader, Td, Th } from "@/shared/ui/page-parts";
import { RecordLogsButton } from "@/shared/ui/record-logs";
import { SidePanel } from "@/shared/ui/side-panel";
import { Badge } from "@ui/badge";
import { Button } from "@ui/button";
import { Card, CardContent } from "@ui/card";
import { can } from "@outlett/auth/permissions";

import { useLocation, useNavigate, useParams } from "react-router";
import { DashboardData } from "@/shared/api/dashboard-data";
import type { RecipesData } from "@outlett/types/dashboard/outlet/inventory-recipes";

import { RecipeIngredients } from "./recipe-ingredients";

const recipeSpec = {
  sorts: ["name"],
  defaultSort: "name",
  filters: { recipe: ["with", "missing"] },
} as const satisfies ListSpec;

export default function RecipesPage() {
  const { outletSlug } = useParams();
  return <DashboardData<RecipesData> includeSearch={false} path={`outlet/${encodeURIComponent(outletSlug!)}/inventory/recipes`}>{(payload) => <View payload={payload} />}</DashboardData>;
}

function View({ payload }: { payload: RecipesData }) {
  const { pathname, search, hash } = useLocation();
  const navigate = useNavigate();
  if (payload.view === "restricted") {
    const { subOutlet } = payload;
    return (
      <>
        <PageHeader title="Item recipes" />
        <Card><CardContent className="p-5"><EmptyState icon={BookOpen} title={`${subOutlet.name} has no menu`} description="Recipes belong to a sub-outlet's menu. Switch to a sub-outlet from the location picker in the sidebar." /></CardContent></Card>
      </>
    );
  }
  const { ctx, access, rows, outletSlug, ingredients } = payload;
  const canWrite = !ctx.isPlatformAdmin && can(access.role, "item:write");
  const showCost = can(access.role, "stock:cost");
  const state = parseList(Object.fromEntries(new URLSearchParams(search)), recipeSpec);
  const list = { state, spec: recipeSpec };
  const missing = rows.filter((row) => row.lines.length === 0).length;
  const filtered = rows.filter((row) =>
    (!state.filters.recipe || (row.lines.length > 0) === (state.filters.recipe === "with"))
    && matchesSearch(state.q, row.name, ...row.lines.map((line) => line.name)),
  );
  const sorted = sortRows(filtered, { name: (row) => row.name }, state.sort, state.dir);
  const page = paginate(sorted, state.page, state.size);
  const selected = rows.find((row) => hash === `#${row.id}`);

  return (
    <>
      <PageHeader title="Item recipes" />
      {rows.length === 0 ? (
        <Card><CardContent className="p-5">
          <EmptyState icon={BookOpen} title="No menu items yet" description="Add menu items on the Menu page first, then come back to record their recipes.">
            <Button asChild><Link href={`/outlet/${outletSlug}/menu`}>Go to Menu</Link></Button>
          </EmptyState>
        </CardContent></Card>
      ) : (
        <Card>
          <CardContent className="p-5">
            <ListToolbar list={list} placeholder="Search menu items or ingredients" chips={[
              { key: "recipe", title: "Recipe", options: [
                { value: "", label: "All menu items", count: rows.length },
                { value: "with", label: "With a recipe", count: rows.length - missing },
                { value: "missing", label: "Without a recipe", count: missing },
              ] },
            ]} />
            <DataTable>
              <thead>
                <tr>
                  <SortTh list={list} column="name">Item</SortTh>
                  <Th className="text-right">Price</Th>
                  {showCost && <Th className="text-right">Ingredient cost</Th>}
                  <Th className="text-right">Actions</Th>
                </tr>
              </thead>
              <tbody>
                {page.rows.length === 0 && (
                  <tr><Td colSpan={showCost ? 4 : 3} className="py-8 text-center text-muted-foreground">No menu items match. <Link href="?" className="underline">Clear filters</Link></Td></tr>
                )}
                {page.rows.map((row) => (
                  <tr key={row.id}>
                    <Td>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium">{row.name}</span>
                        {!row.active && <Badge variant="secondary">Off menu</Badge>}
                      </div>
                    </Td>
                    <Td className="text-right tabular-nums">{row.price ? formatINR(row.price, true) : "—"}</Td>
                    {showCost && <Td className="text-right tabular-nums">
                      {row.recipeCost ? formatINR(row.recipeCost, true) : "—"}
                      {row.recipeCost && row.price && Number(row.price) > 0 && (
                        <span className="ml-1 text-xs text-muted-foreground">({Math.round(Number(row.recipeCost) / Number(row.price) * 100)}%)</span>
                      )}
                    </Td>}
                    <Td>
                      <div className="flex items-center justify-end gap-2">
                        <RecordLogsButton outletSlug={outletSlug} kind="menu_item" id={row.id} name={row.name} />
                        <Button asChild variant="outline" size="sm">
                          <Link href={`${pathname}${search}#${row.id}`} scroll={false} aria-label={`Ingredients for ${row.name}`}>
                            {row.lines.length > 0 ? `${row.lines.length} ingredient${row.lines.length === 1 ? "" : "s"}` : canWrite ? "Add recipe" : "No recipe"}
                          </Link>
                        </Button>
                      </div>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </DataTable>
            <Pagination list={list} page={page} noun="menu items" />
          </CardContent>
        </Card>
      )}
      <SidePanel open={!!selected} title={selected?.name ?? "Recipe ingredients"} subtitle="Ingredients per portion"
        onClose={() => void navigate({ pathname, search }, { replace: true, preventScrollReset: true })}>
        {selected && <RecipeIngredients key={selected.id} outletSlug={outletSlug} item={selected} ingredients={ingredients} canWrite={canWrite} showCost={showCost} />}
      </SidePanel>
    </>
  );
}
