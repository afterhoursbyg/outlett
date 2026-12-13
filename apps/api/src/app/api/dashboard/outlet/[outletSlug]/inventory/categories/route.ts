import { loadCategoriesData } from "@/server/dashboard/outlet/inventory-categories";
import { respond } from "@/server/http";

export function GET(_request: Request, { params }: { params: Promise<{ outletSlug: string }> }) {
  return respond(async () => loadCategoriesData(await params));
}
