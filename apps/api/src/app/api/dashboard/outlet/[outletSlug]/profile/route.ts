import { loadOutletProfileData } from "@/server/dashboard/outlet/profile";
import { respond } from "@/server/http";

export function GET(_request: Request, { params }: { params: Promise<{ outletSlug: string }> }) {
  return respond(async () => loadOutletProfileData(await params));
}
