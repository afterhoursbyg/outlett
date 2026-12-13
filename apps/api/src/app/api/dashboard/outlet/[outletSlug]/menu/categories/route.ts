import { loadMenuCategoriesData } from "@/server/dashboard/outlet/menu-categories";
import { respond } from "@/server/http";

export function GET(_request: Request, { params }: { params: Promise<{ outletSlug: string }> }) {
  return respond(async () => loadMenuCategoriesData(await params));
}
