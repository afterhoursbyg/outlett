import { respond } from "@/server/http";
import { outletEventSocket } from "@/server/realtime";
import { requireOutletContext } from "@/server/session";

export function GET(_request: Request, { params }: { params: Promise<{ outletSlug: string }> }) {
  return respond(async () => {
    const { ctx } = await requireOutletContext((await params).outletSlug);
    return { socket: outletEventSocket(ctx.outletId) };
  });
}
