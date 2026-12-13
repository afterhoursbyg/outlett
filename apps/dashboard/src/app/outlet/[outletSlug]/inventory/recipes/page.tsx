import { BookOpen } from "lucide-react";
import Link from "@outlett/api-client/router";

import { RecipeBoard } from "@/components/menu/menu";
import { EmptyState, PageHeader } from "@/components/shared/page-parts";
import { Button } from "@ui/button";
import { Card, CardContent } from "@ui/card";
import { can } from "@outlett/auth/permissions";

import { useParams } from "react-router";
import { DashboardData } from "@/lib/dashboard-data";
import type { RecipesData } from "@outlett/types/dashboard/outlet/inventory-recipes";

export default function RecipesPage() {
  const { outletSlug } = useParams();
  return <DashboardData<RecipesData> path={`outlet/${encodeURIComponent(outletSlug!)}/inventory/recipes`}>{(payload) => <View payload={payload} />}</DashboardData>;
}

function View({ payload }: { payload: RecipesData }) {
  if (payload.view === "restricted") {
    const { subOutlet } = payload;
    return (
      <>
        <PageHeader title="Item recipes" />
        <Card><CardContent className="p-5"><EmptyState icon={BookOpen} title={`${subOutlet.name} has no menu`} description="Recipes belong to a sub-outlet's menu. Switch to a sub-outlet from the location picker in the sidebar." /></CardContent></Card>
      </>
    );
  }
  const { ctx, access, subOutlet, rows, outletSlug, ingredients } = payload;
  const canWrite = !ctx.isPlatformAdmin && can(access.role, "item:write");

  return (
    <>
      <PageHeader title="Item recipes" description={`What goes into one portion of each menu item on ${subOutlet.name}'s menu, using items from the catalog.`} />
      {rows.length === 0 ? (
        <Card><CardContent className="p-5">
          <EmptyState icon={BookOpen} title="No menu items yet" description="Add menu items on the Menu page first, then come back to record their recipes.">
            <Button asChild><Link href={`/outlet/${outletSlug}/menu`}>Go to Menu</Link></Button>
          </EmptyState>
        </CardContent></Card>
      ) : (
        <RecipeBoard outletSlug={outletSlug} rows={rows} ingredients={ingredients} canWrite={canWrite} showCost={can(access.role, "stock:cost")} />
      )}
    </>
  );
}
