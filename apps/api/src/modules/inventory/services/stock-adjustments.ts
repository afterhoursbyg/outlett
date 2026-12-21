import { sql } from "drizzle-orm";
import type { z } from "zod";

import { todayIST } from "@core/lib/format";
import { authorize, ServiceError, type RequestContext } from "@outlett/auth/context";
import { adjustments } from "@outlett/database/schema";
import { withOutlet } from "@outlett/database/with-outlet";
import type { stockQuantityEditSchema } from "@outlett/validators/inventory";
import { ensureBalanceInTx, postMovementInTx } from "./stock";

export async function setStockQuantity(ctx: RequestContext, input: z.infer<typeof stockQuantityEditSchema>) {
  authorize(ctx, "approval:approve");
  if (ctx.subOutletId !== input.subOutletId) throw new ServiceError("The selected location changed. Reopen the stock editor.");

  return withOutlet(ctx, async (tx) => {
    const date = todayIST();
    const { rows: locations } = await tx.execute<{ store: boolean; products: boolean }>(sql`
      select outlet_stock as store, product_stock_enabled as products
      from sub_outlets where id = ${ctx.subOutletId} and outlet_id = ${ctx.outletId} and active
      for share`);
    const location = locations[0];
    if (!location) throw new ServiceError("This stock location is unavailable.");

    const { rows: stockItems } = await tx.execute<{ name: string; kind: "RAW_MATERIAL" | "PRODUCT"; stocked: boolean }>(sql`
      select i.name, i.kind, exists (
        select 1 from stock_balances b where b.sub_outlet_id = ${ctx.subOutletId} and b.item_id = i.id
      ) as stocked
      from items i where i.id = ${input.itemId} and i.outlet_id = ${ctx.outletId} and i.deleted_at is null`);
    const item = stockItems[0];
    if (!item || (!location.store && !item.stocked) || (item.kind === "PRODUCT" && (location.store || !location.products))) {
      throw new ServiceError("This item is not stocked at the selected location.");
    }

    await ensureBalanceInTx(tx, ctx.outletId, ctx.subOutletId, input.itemId);
    const { rows: balances } = await tx.execute<{ difference: string; unchanged: boolean; stale: boolean }>(sql`
      select (${input.quantity}::numeric - qty_on_hand)::text as difference,
        qty_on_hand = ${input.quantity}::numeric as unchanged,
        qty_on_hand <> ${input.expectedQuantity}::numeric as stale
      from stock_balances where sub_outlet_id = ${ctx.subOutletId} and item_id = ${input.itemId}
      for update`);
    const balance = balances[0];
    if (balance.unchanged) return `${item.name} stock is already at that quantity.`;
    if (balance.stale) throw new ServiceError("The stock quantity changed. Refresh the Stock page and reopen the editor.");

    const [adjustment] = await tx.insert(adjustments).values({
      outletId: ctx.outletId,
      subOutletId: ctx.subOutletId,
      itemId: input.itemId,
      qtyBase: balance.difference,
      reason: "Stock quantity edited",
      status: "POSTED",
      occurredOn: date,
      approvedBy: ctx.userId,
      createdBy: ctx.userId,
    }).returning({ id: adjustments.id });
    await postMovementInTx(tx, ctx, {
      itemId: input.itemId,
      type: "ADJUSTMENT",
      qtyBase: balance.difference,
      occurredOn: date,
      sourceType: "adjustment",
      sourceId: adjustment.id,
      idempotencyKey: `stock-adjustment:${adjustment.id}`,
    });
    return `${item.name} stock updated.`;
  });
}
