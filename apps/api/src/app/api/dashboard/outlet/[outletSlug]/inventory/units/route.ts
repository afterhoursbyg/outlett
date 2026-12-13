import { loadUnitsData } from "@/server/dashboard/outlet/inventory-units";
import { respond } from "@/server/http";

export function GET(_request: Request, { params }: { params: Promise<{ outletSlug: string }> }) {
  return respond(async () => loadUnitsData(await params));
}
