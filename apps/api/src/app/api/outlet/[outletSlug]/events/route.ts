import { respond } from "@/server/http";
import { outletEventStream } from "@/server/realtime";
import { requireOutletContext } from "@/server/session";

export function GET(request: Request, { params }: { params: Promise<{ outletSlug: string }> }) {
  return respond(async () => {
    const { ctx } = await requireOutletContext((await params).outletSlug);
    return outletEventStream(ctx.outletId, request.signal);
  });
}
