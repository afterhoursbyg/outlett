import { eq } from "drizzle-orm";

import { outletSettings } from "@outlett/database/schema";
import { withOutlet } from "@outlett/database/with-outlet";
import { authorizeRead, type RequestContext } from "@outlett/auth/context";

export async function getOutletSettings(ctx: RequestContext) {
  authorizeRead(ctx, "stock:read");
  return withOutlet(ctx, async (tx) => {
    const [row] = await tx.select().from(outletSettings).where(eq(outletSettings.outletId, ctx.outletId)).limit(1);
    return row;
  });
}
