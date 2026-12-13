import { loadMenuItemsData } from "@/server/dashboard/outlet/menu-items";
import { respond } from "@/server/http";

export function GET(_request: Request, { params }: { params: Promise<{ outletSlug: string }> }) {
  return respond(async () => loadMenuItemsData(await params));
}
