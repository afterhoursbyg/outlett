import { loadRecipesData } from "@/server/dashboard/outlet/inventory-recipes";
import { respond } from "@/server/http";

export function GET(_request: Request, { params }: { params: Promise<{ outletSlug: string }> }) {
  return respond(async () => loadRecipesData(await params));
}
