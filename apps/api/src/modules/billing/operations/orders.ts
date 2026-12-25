import { notifyBillingChange } from "../changes";
import { requireBillingContext } from "../context";
import { ServiceError } from "@outlett/auth/context";
import { rememberSubOutlet } from "../../auth/session";
import { billOrderItems, cancelOrder, changeOrderItem, editSettledBill, findOrderByNo, generateBill, sendKot, shiftTable, updateOrderDetails, setItemAvailability, setOrderDiscount, setOrderPackingCharge, setOrderTip, settleOrder } from "../services/billing";
import { billEditSchema, billItemsSchema, cancelSchema, discountSchema, kotSchema, orderDetailsSchema, packingSchema, tipSchema, settleSchema } from "@outlett/validators/billing";

export type BillingResult<T = undefined> = { ok: true; message: string; data: T } | { ok: false; message: string };

async function run<T>(fn: () => Promise<{ message: string; data: T }>, outletId: string, change: "orders" | "menu" = "orders"): Promise<BillingResult<T>> {
  try {
    const result = await fn();
    notifyBillingChange(outletId, change);
    return { ok: true, ...result };
  } catch (error) {
    if (error instanceof ServiceError) return { ok: false, message: error.message };
    // Two phones opening the same table at once: the second one loses the race.
    if (error instanceof Error && /orders_one_running_per_table/.test(String((error as { cause?: unknown }).cause ?? error.message))) return { ok: false, message: "That table already has a running order. Go back to Tables and open it." };
    console.error(error);
    return { ok: false, message: "Something went wrong. Nothing was saved." };
  }
}

const invalid = (message?: string): BillingResult<never> => ({ ok: false, message: message ?? "Check the details and try again." });

export async function sendKotAction(outletSlug: string, payload: unknown) {
  const { ctx } = await requireBillingContext(outletSlug);
  const parsed = kotSchema.safeParse(payload);
  if (!parsed.success) return invalid(parsed.error.issues[0]?.message);
  return run(async () => {
    const r = await sendKot(ctx, parsed.data);
    return { message: `KOT ${r.kotNo} sent for order #${r.orderNo}.`, data: r };
  }, ctx.outletId);
}

export async function billItemsAction(outletSlug: string, payload: unknown) {
  const { ctx } = await requireBillingContext(outletSlug);
  const parsed = billItemsSchema.safeParse(payload);
  if (!parsed.success) return invalid(parsed.error.issues[0]?.message);
  return run(async () => {
    const data = await billOrderItems(ctx, parsed.data);
    return { message: `Bill #${data.orderNo} generated.`, data };
  }, ctx.outletId);
}

export async function updateDetailsAction(outletSlug: string, orderId: string, payload: unknown) {
  const { ctx } = await requireBillingContext(outletSlug);
  const parsed = orderDetailsSchema.safeParse(payload);
  if (!parsed.success) return invalid(parsed.error.issues[0]?.message);
  return run(async () => {
    const r = await updateOrderDetails(ctx, orderId, parsed.data);
    return { message: `Order #${r.orderNo} updated.`, data: undefined };
  }, ctx.outletId);
}

export async function shiftTableAction(outletSlug: string, orderId: string, tableId: string) {
  const { ctx } = await requireBillingContext(outletSlug);
  return run(async () => {
    const r = await shiftTable(ctx, orderId, tableId);
    return { message: `Order #${r.orderNo} moved to table ${r.tableName}.`, data: undefined };
  }, ctx.outletId);
}

export async function changeItemAction(outletSlug: string, orderId: string, itemId: string, qty: number) {
  const { ctx } = await requireBillingContext(outletSlug);
  return run(async () => {
    const name = await changeOrderItem(ctx, orderId, itemId, qty);
    return { message: qty === 0 ? `${name} removed.` : `${name} changed to ${qty}.`, data: undefined };
  }, ctx.outletId);
}

export async function packingAction(outletSlug: string, orderId: string, packingCharge: string) {
  const { ctx } = await requireBillingContext(outletSlug);
  const parsed = packingSchema.safeParse({ packingCharge });
  if (!parsed.success) return invalid(parsed.error.issues[0]?.message);
  return run(async () => {
    await setOrderPackingCharge(ctx, orderId, parsed.data.packingCharge);
    return { message: Number(parsed.data.packingCharge) > 0 ? "Packing charge added." : "Packing charge removed.", data: undefined };
  }, ctx.outletId);
}

export async function tipAction(outletSlug: string, orderId: string, tip: string) {
  const { ctx } = await requireBillingContext(outletSlug);
  const parsed = tipSchema.safeParse({ tip });
  if (!parsed.success) return invalid(parsed.error.issues[0]?.message);
  return run(async () => {
    await setOrderTip(ctx, orderId, parsed.data.tip);
    return { message: Number(parsed.data.tip) > 0 ? "Tip added." : "Tip removed.", data: undefined };
  }, ctx.outletId);
}

export async function discountAction(outletSlug: string, orderId: string, discount: string) {
  const { ctx } = await requireBillingContext(outletSlug);
  const parsed = discountSchema.safeParse({ discount });
  if (!parsed.success) return invalid(parsed.error.issues[0]?.message);
  return run(async () => {
    await setOrderDiscount(ctx, orderId, parsed.data.discount);
    return { message: Number(parsed.data.discount) > 0 ? "Discount applied." : "Discount removed.", data: undefined };
  }, ctx.outletId);
}

export async function billAction(outletSlug: string, orderId: string) {
  const { ctx } = await requireBillingContext(outletSlug);
  return run(async () => ({ message: `Bill ready for order #${await generateBill(ctx, orderId)}.`, data: undefined }), ctx.outletId);
}

export async function settleAction(outletSlug: string, orderId: string, pay: unknown) {
  const { ctx } = await requireBillingContext(outletSlug);
  const parsed = settleSchema.safeParse(pay);
  if (!parsed.success) return invalid(parsed.error.issues[0]?.message);
  return run(async () => ({ message: `Order #${await settleOrder(ctx, orderId, parsed.data)} settled.`, data: undefined }), ctx.outletId);
}

export async function editBillAction(outletSlug: string, orderId: string, input: unknown) {
  const { ctx } = await requireBillingContext(outletSlug);
  const parsed = billEditSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error.issues[0]?.message);
  return run(async () => ({ message: `Bill #${await editSettledBill(ctx, orderId, parsed.data)} updated.`, data: undefined }), ctx.outletId);
}

export async function cancelAction(outletSlug: string, orderId: string, reason: string) {
  const { ctx } = await requireBillingContext(outletSlug);
  const parsed = cancelSchema.safeParse({ reason });
  if (!parsed.success) return invalid(parsed.error.issues[0]?.message);
  return run(async () => ({ message: `Order #${await cancelOrder(ctx, orderId, parsed.data.reason)} cancelled.`, data: undefined }), ctx.outletId);
}

/** Owners and managers can bill in any sub-outlet; this remembers which one this device works in. */
export async function switchSubOutletAction(outletSlug: string, subOutletId: string) {
  const { access, locations } = await requireBillingContext(outletSlug);
  if (!locations.some((s) => s.id === subOutletId)) return { ok: false, message: "That sub-outlet is not available." };
  rememberSubOutlet(access.outletId, subOutletId);

  return { ok: true, message: "" };
}

export async function setItemAvailabilityAction(outletSlug: string, menuItemId: string, active: boolean) {
  const { ctx } = await requireBillingContext(outletSlug);
  return run(async () => ({ message: `${await setItemAvailability(ctx, menuItemId, active)} turned ${active ? "on" : "off"}.`, data: undefined }), ctx.outletId, "menu");
}

/** "Bill No" search in the top bar: the order's id, or null when there is no such bill. */
export async function findOrderAction(outletSlug: string, orderNo: number) {
  const { ctx } = await requireBillingContext(outletSlug);
  return findOrderByNo(ctx, orderNo);
}
