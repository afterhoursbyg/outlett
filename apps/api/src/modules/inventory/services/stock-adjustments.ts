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
    const { rows: balances } = await tx.execute<{ difference: string; empty: boolean; unchanged: boolean; stale: boolean }>(sql`
      select (${input.quantity}::numeric - qty_on_hand)::text as difference,
        qty_on_hand = 0 as empty,
        qty_on_hand = ${input.quantity}::numeric as unchanged,
        qty_on_hand <> ${input.expectedQuantity}::numeric as stale
      from stock_balances where sub_outlet_id = ${ctx.subOutletId} and item_id = ${input.itemId}
      for update`);
    const balance = balances[0];
    if (balance.unchanged && input.totalCost === undefined) return `${item.name} stock is already at that quantity.`;
    if (balance.stale) throw new ServiceError("The stock quantity changed. Refresh the Stock page and reopen the editor.");

    // Read history after locking the balance so a concurrent receipt at the store
    // cannot turn a first-stock entry into a costed adjustment.
    const { rows: [history] } = await tx.execute<{ exists: boolean }>(sql`
      select exists (
        select 1 from stock_movements where outlet_id = ${ctx.outletId} and item_id = ${input.itemId}
      )`);
    const initialStock = location.store && item.kind === "RAW_MATERIAL" && balance.empty && !history.exists;
    let unitCost: string | undefined;
    if (initialStock) {
      if (balance.unchanged) throw new ServiceError("Enter an initial quantity greater than zero.");
      if (input.totalCost === undefined) throw new ServiceError("Enter the total cost for the initial stock.");
      const { rows: [cost] } = await tx.execute<{ unitCost: string }>(sql`
        select round(${input.totalCost}::numeric / ${input.quantity}::numeric, 4)::text as "unitCost"`);
      unitCost = cost.unitCost;
      if (Number(unitCost) >= 10_000_000_000) throw new ServiceError("The total cost is too high for this quantity.");
    } else {
      if (input.totalCost !== undefined) throw new ServiceError("This item already has stock history. Reopen the editor and enter a quantity and reason.");
      if (item.kind === "RAW_MATERIAL" && !input.reason) throw new ServiceError("Enter a reason for the stock adjustment.");
    }

    const reason = initialStock ? "Initial stock entered" : input.reason ?? "Stock quantity edited";
    const [adjustment] = await tx.insert(adjustments).values({
      outletId: ctx.outletId,
      subOutletId: ctx.subOutletId,
      itemId: input.itemId,
      qtyBase: balance.difference,
      reason,
      status: "POSTED",
      occurredOn: date,
      approvedBy: ctx.userId,
      createdBy: ctx.userId,
    }).returning({ id: adjustments.id });
    await postMovementInTx(tx, ctx, {
      itemId: input.itemId,
      type: "ADJUSTMENT",
      qtyBase: balance.difference,
      unitCost,
      initialTotalCost: input.totalCost,
      occurredOn: date,
      sourceType: "adjustment",
      sourceId: adjustment.id,
      reason,
      idempotencyKey: `stock-adjustment:${adjustment.id}`,
    });
    return `${item.name} stock updated.`;
  });
}
