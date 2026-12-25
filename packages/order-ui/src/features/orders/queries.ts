import { useMutation, useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query";
import type { BillingMenu, OrderDetail, OrderLog } from "@outlett/types/billing";
import type { BillItemsInput, KotInput, SettleInput } from "@outlett/validators/billing";
import { notify } from "@ui/toast";
import { useBilling } from "../../shared/outlet-session";
import { billingKeys, getOutletJson, type Scope } from "../../shared/outlet-api";
import { billAction, billItemsAction, cancelAction, editBillAction, changeItemAction, discountAction, packingAction, sendKotAction, settleAction, shiftTableAction, tipAction, updateDetailsAction, type BillingResult } from "./api";

export function useMenu() {
  const s = useBilling();
  return useQuery({ queryKey: billingKeys.menuList(s), queryFn: ({ signal }) => getOutletJson<BillingMenu>(s.outletSlug, "menu", signal), staleTime: 60_000 });
}

/** Shared by the order screen's query and its "fetch the latest now" calls before printing. */
export const orderQueryOptions = (s: Scope, orderId: string) => ({
  queryKey: billingKeys.order(s, orderId),
  queryFn: ({ signal }: { signal?: AbortSignal }) => getOutletJson<OrderDetail | null>(s.outletSlug, `orders/${orderId}`, signal),
});

export function useOrder(orderId: string | null) {
  const s = useBilling();
  return useQuery({ ...orderQueryOptions(s, orderId ?? "new"), enabled: !!orderId, staleTime: 5_000 });
}

export function useOrderLogs(orderId: string | null) {
  const s = useBilling();
  return useQuery({ queryKey: [...billingKeys.order(s, orderId ?? "none"), "logs"], queryFn: ({ signal }) => getOutletJson<OrderLog[]>(s.outletSlug, `orders/${orderId}/logs`, signal), enabled: !!orderId, gcTime: 0 });
}

/* Mutations ---------------------------------------------------------------------- */

/**
 * Wraps a server action as a mutation: a refusal becomes an error (shown by the caller),
 * a success shows its message and marks the affected queries stale so every screen refetches.
 */
function useBillingMutation<V, T>(name: string, action: (outletSlug: string, variables: V) => Promise<BillingResult<T>>, invalidate: (s: Scope) => QueryKey, options: { quiet?: boolean } = {}) {
  const s = useBilling();
  const client = useQueryClient();
  return useMutation({
    mutationKey: [...billingKeys.all(s), "mutation", name],
    mutationFn: async (variables: V) => {
      const result = await action(s.outletSlug, variables);
      if (!result.ok) throw new Error(result.message);
      return result;
    },
    onSuccess: (result) => { if (!options.quiet) notify(result.message); },
    // Refetch whether it worked or not: after a refusal the screen is probably out of date.
    onSettled: () => client.invalidateQueries({ queryKey: invalidate(s) }),
  });
}

export type KotVariables = KotInput;

export const useBillItems = () => useBillingMutation("bill-items", (slug, v: BillItemsInput) => billItemsAction(slug, v), billingKeys.orders, { quiet: true });
export const useSendKot = () => useBillingMutation("kot", (slug, v: KotVariables) => sendKotAction(slug, v), billingKeys.orders);
export type OrderDetailsVariables = { orderId: string; customerName: string; customerPhone: string; persons: string; note: string };
export const useUpdateDetails = () => useBillingMutation("details", (slug, { orderId, ...details }: OrderDetailsVariables) => updateDetailsAction(slug, orderId, details), billingKeys.orders);
export const useShiftTable = () => useBillingMutation("shift-table", (slug, v: { orderId: string; tableId: string }) => shiftTableAction(slug, v.orderId, v.tableId), billingKeys.orders);
export const useChangeItem = () => useBillingMutation("change-item", (slug, v: { orderId: string; itemId: string; qty: number }) => changeItemAction(slug, v.orderId, v.itemId, v.qty), billingKeys.orders);
export const useDiscount = () => useBillingMutation("discount", (slug, v: { orderId: string; discount: string }) => discountAction(slug, v.orderId, v.discount), billingKeys.orders);
export const usePacking = () => useBillingMutation("packing", (slug, v: { orderId: string; packingCharge: string }) => packingAction(slug, v.orderId, v.packingCharge), billingKeys.orders, { quiet: true });
export const useTip = () => useBillingMutation("tip", (slug, v: { orderId: string; tip: string }) => tipAction(slug, v.orderId, v.tip), billingKeys.orders, { quiet: true });
export const useGenerateBill = () => useBillingMutation("bill", (slug, v: { orderId: string }) => billAction(slug, v.orderId), billingKeys.orders, { quiet: true });
export const useSettle = () => useBillingMutation("settle", (slug, v: { orderId: string; pay: SettleInput }) => settleAction(slug, v.orderId, v.pay), billingKeys.orders);
export const useEditBill = () => useBillingMutation("edit-bill", (slug, v: { orderId: string; discount: string; pay: Record<"cash" | "upi" | "card" | "other", string> }) => editBillAction(slug, v.orderId, { discount: v.discount, ...v.pay }), billingKeys.orders);
export const useCancelOrder = () => useBillingMutation("cancel", (slug, v: { orderId: string; reason: string }) => cancelAction(slug, v.orderId, v.reason), billingKeys.orders);
