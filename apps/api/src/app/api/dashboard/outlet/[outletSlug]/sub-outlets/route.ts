import { loadSubOutletsData } from "@/server/dashboard/outlet/sub-outlets";
import { respond } from "@/server/http";

export function GET(_request: Request, { params }: { params: Promise<{ outletSlug: string }> }) {
  return respond(async () => loadSubOutletsData(await params));
}
