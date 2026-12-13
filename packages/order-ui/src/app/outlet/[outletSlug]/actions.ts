import { postOperation } from "@outlett/api-client";
import type * as Operations from "@outlett/types/billing/orders";

export type BillingResult<T = undefined> = { ok: true; message: string; data: T } | { ok: false; message: string };
export const sendKotAction = (...args: Parameters<typeof Operations.sendKotAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.sendKotAction>>>("/api/billing/orders/sendKotAction", args);

export const updateDetailsAction = (...args: Parameters<typeof Operations.updateDetailsAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.updateDetailsAction>>>("/api/billing/orders/updateDetailsAction", args);

export const shiftTableAction = (...args: Parameters<typeof Operations.shiftTableAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.shiftTableAction>>>("/api/billing/orders/shiftTableAction", args);

export const changeItemAction = (...args: Parameters<typeof Operations.changeItemAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.changeItemAction>>>("/api/billing/orders/changeItemAction", args);

export const packingAction = (...args: Parameters<typeof Operations.packingAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.packingAction>>>("/api/billing/orders/packingAction", args);

export const tipAction = (...args: Parameters<typeof Operations.tipAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.tipAction>>>("/api/billing/orders/tipAction", args);

export const discountAction = (...args: Parameters<typeof Operations.discountAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.discountAction>>>("/api/billing/orders/discountAction", args);

export const billAction = (...args: Parameters<typeof Operations.billAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.billAction>>>("/api/billing/orders/billAction", args);

export const settleAction = (...args: Parameters<typeof Operations.settleAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.settleAction>>>("/api/billing/orders/settleAction", args);

export const editBillAction = (...args: Parameters<typeof Operations.editBillAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.editBillAction>>>("/api/billing/orders/editBillAction", args);

export const cancelAction = (...args: Parameters<typeof Operations.cancelAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.cancelAction>>>("/api/billing/orders/cancelAction", args);

export const switchSubOutletAction = (...args: Parameters<typeof Operations.switchSubOutletAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.switchSubOutletAction>>>("/api/billing/orders/switchSubOutletAction", args);

export const setItemAvailabilityAction = (...args: Parameters<typeof Operations.setItemAvailabilityAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.setItemAvailabilityAction>>>("/api/billing/orders/setItemAvailabilityAction", args);

export const findOrderAction = (...args: Parameters<typeof Operations.findOrderAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.findOrderAction>>>("/api/billing/orders/findOrderAction", args);
