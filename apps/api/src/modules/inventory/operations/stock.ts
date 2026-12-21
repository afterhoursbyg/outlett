import { stockQuantityEditSchema } from "@outlett/validators/inventory";

import { runAction, zodMessage } from "../../../server/action-state";
import { requireOutletContext } from "../../auth/session";
import { setStockQuantity } from "../services/stock-adjustments";

export async function setStockQuantityAction(outletSlug: string, input: unknown) {
  const { ctx } = await requireOutletContext(outletSlug);
  const parsed = stockQuantityEditSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: zodMessage(parsed.error), at: Date.now() };
  return runAction(() => setStockQuantity(ctx, parsed.data));
}
