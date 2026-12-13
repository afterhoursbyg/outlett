"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { createContext, useContext } from "react";
import { ApiError, apiJson } from "@outlett/api-client";

import { billAction, cancelAction, editBillAction, changeItemAction, discountAction, packingAction, sendKotAction, setItemAvailabilityAction, settleAction, shiftTableAction, tipAction, updateDetailsAction, type BillingResult } from "../app/outlet/[outletSlug]/actions";
import type { Page } from "@core/lib/list-params";
import type { BillingAppMode, BillingPermission } from "@outlett/auth/billing-permissions";
import type { AvailabilityItem, BillingMenu, FloorTable, LiveOrder, OrderDetail, OrderLog, OrderRow, OrderType, RunningOrder } from "@outlett/types/billing";
import { notify } from "@ui/toast";

/* Who is using the app -------------------------------------------------------------- */

export type BillingSession = {
  outletSlug: string; outletName: string; subOutlet: { id: string; name: string }; locations: { id: string; name: string }[];
  userName: string; roleLabel: string; allowed: BillingPermission[];
  mode: BillingAppMode;
};

const SessionContext = createContext<BillingSession | null>(null);
export const BillingSessionProvider = SessionContext.Provider;

export function useBilling() {
  const session = useContext(SessionContext);
  if (!session) throw new Error("useBilling must be used inside the outlet layout.");
  return { ...session, base: `/outlet/${session.outletSlug}`, can: (p: BillingPermission) => session.allowed.includes(p) };
}

/* Query keys --------------------------------------------------------------------- */

/**
 * Every key starts with the outlet and sub-outlet, so switching sub-outlet never shows another one's data.
 * "orders" keys change with every KOT, bill or payment; "menu" keys only when the menu changes.
 */
export const billingKeys = {
  all: (s: Scope) => ["billing", s.outletSlug, s.subOutlet.id] as const,
  orders: (s: Scope) => [...billingKeys.all(s), "orders"] as const,
  floor: (s: Scope) => [...billingKeys.orders(s), "floor"] as const,
  live: (s: Scope) => [...billingKeys.orders(s), "live"] as const,
  order: (s: Scope, id: string) => [...billingKeys.orders(s), "detail", id] as const,
  bills: (s: Scope, date: string) => [...billingKeys.orders(s), "bills", date] as const,
  menu: (s: Scope) => [...billingKeys.all(s), "menu"] as const,
  menuList: (s: Scope) => [...billingKeys.menu(s), "list"] as const,
  availability: (s: Scope) => [...billingKeys.menu(s), "availability"] as const,
};
type Scope = Pick<BillingSession, "outletSlug" | "subOutlet">;

/* Fetching ----------------------------------------------------------------------- */

async function getJson<T>(outletSlug: string, path: string, signal?: AbortSignal): Promise<T> {
  try {
    return await apiJson<T>(`/api/outlet/${encodeURIComponent(outletSlug)}/${path}`, { signal });
  } catch (error) {
    if (error instanceof ApiError && error.destination) window.location.replace(error.destination);
    throw error;
  }
}

export function useFloor() {
  const s = useBilling();
  return useQuery({ queryKey: billingKeys.floor(s), queryFn: ({ signal }) => getJson<{ tables: FloorTable[]; others: RunningOrder[] }>(s.outletSlug, "floor", signal), staleTime: 5_000 });
}

export function useLiveOrders() {
  const s = useBilling();
  return useQuery({ queryKey: billingKeys.live(s), queryFn: ({ signal }) => getJson<LiveOrder[]>(s.outletSlug, "live", signal), staleTime: 5_000 });
}

export function useMenu() {
  const s = useBilling();
  // Outlet events invalidate the cached menu when another device makes a change.
  return useQuery({ queryKey: billingKeys.menuList(s), queryFn: ({ signal }) => getJson<BillingMenu>(s.outletSlug, "menu", signal), staleTime: 60_000 });
}

export function useItemAvailability(enabled = true) {
  const s = useBilling();
  return useQuery({ queryKey: billingKeys.availability(s), queryFn: ({ signal }) => getJson<AvailabilityItem[]>(s.outletSlug, "availability", signal), staleTime: 30_000, enabled });
}

/** Shared by the order screen's query and its "fetch the latest now" calls before printing. */
export const orderQueryOptions = (s: Scope, orderId: string) => ({
  queryKey: billingKeys.order(s, orderId),
  queryFn: ({ signal }: { signal?: AbortSignal }) => getJson<OrderDetail | null>(s.outletSlug, `orders/${orderId}`, signal),
});

export function useOrder(orderId: string | null) {
  const s = useBilling();
  return useQuery({ ...orderQueryOptions(s, orderId ?? "new"), enabled: !!orderId, staleTime: 5_000 });
}

/** One page of the Orders screen. `filters` are the submitted search fields plus tab, sort and page; empty ones are left out of the request. */
export function useOrderSearch(filters: Record<string, string>) {
  const s = useBilling();
  const query = new URLSearchParams(Object.entries(filters).filter(([, v]) => v.trim() !== "")).toString();
  // The page before stays on screen while the next one loads, so the table does not jump.
  return useQuery({ queryKey: billingKeys.bills(s, query || "default"), queryFn: ({ signal }) => getJson<Page<OrderRow>>(s.outletSlug, `bills${query ? `?${query}` : ""}`, signal), staleTime: 10_000, placeholderData: keepPreviousData });
}

export function useOrderLogs(orderId: string | null) {
  const s = useBilling();
  return useQuery({ queryKey: [...billingKeys.order(s, orderId ?? "none"), "logs"], queryFn: ({ signal }) => getJson<OrderLog[]>(s.outletSlug, `orders/${orderId}/logs`, signal), enabled: !!orderId, staleTime: 0 });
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

export type KotVariables = { orderId?: string; type: OrderType; tableId?: string; customerName?: string; customerPhone?: string; persons?: number; orderNote?: string; items: { menuItemId: string; qty: number }[] };

export const useSendKot = () => useBillingMutation("kot", (slug, v: KotVariables) => sendKotAction(slug, v), billingKeys.orders);
export type OrderDetailsVariables = { orderId: string; customerName: string; customerPhone: string; persons: string; note: string };
export const useUpdateDetails = () => useBillingMutation("details", (slug, { orderId, ...details }: OrderDetailsVariables) => updateDetailsAction(slug, orderId, details), billingKeys.orders);
export const useShiftTable = () => useBillingMutation("shift-table", (slug, v: { orderId: string; tableId: string }) => shiftTableAction(slug, v.orderId, v.tableId), billingKeys.orders);
export const useChangeItem = () => useBillingMutation("change-item", (slug, v: { orderId: string; itemId: string; qty: number }) => changeItemAction(slug, v.orderId, v.itemId, v.qty), billingKeys.orders);
export const useDiscount = () => useBillingMutation("discount", (slug, v: { orderId: string; discount: string }) => discountAction(slug, v.orderId, v.discount), billingKeys.orders);
export const usePacking = () => useBillingMutation("packing", (slug, v: { orderId: string; packingCharge: string }) => packingAction(slug, v.orderId, v.packingCharge), billingKeys.orders, { quiet: true });
export const useTip = () => useBillingMutation("tip", (slug, v: { orderId: string; tip: string }) => tipAction(slug, v.orderId, v.tip), billingKeys.orders, { quiet: true });
export const useGenerateBill = () => useBillingMutation("bill", (slug, v: { orderId: string }) => billAction(slug, v.orderId), billingKeys.orders, { quiet: true });
export const useSettle = () => useBillingMutation("settle", (slug, v: { orderId: string; pay: Record<"cash" | "upi" | "card" | "other", string> }) => settleAction(slug, v.orderId, v.pay), billingKeys.orders);
export const useEditBill = () => useBillingMutation("edit-bill", (slug, v: { orderId: string; discount: string; pay: Record<"cash" | "upi" | "card" | "other", string> }) => editBillAction(slug, v.orderId, { discount: v.discount, ...v.pay }), billingKeys.orders);
export const useCancelOrder = () => useBillingMutation("cancel", (slug, v: { orderId: string; reason: string }) => cancelAction(slug, v.orderId, v.reason), billingKeys.orders);

/** Item on/off flips at once on screen and rolls back if the server refuses. */
export function useSetItemAvailability() {
  const s = useBilling();
  const client = useQueryClient();
  const key = billingKeys.availability(s);
  return useMutation({
    mutationKey: [...billingKeys.all(s), "mutation", "availability"],
    mutationFn: async (v: { id: string; active: boolean }) => {
      const result = await setItemAvailabilityAction(s.outletSlug, v.id, v.active);
      if (!result.ok) throw new Error(result.message);
      return result;
    },
    onMutate: async (v) => {
      await client.cancelQueries({ queryKey: key });
      const previous = client.getQueryData<AvailabilityItem[]>(key);
      client.setQueryData<AvailabilityItem[]>(key, (items) => items?.map((i) => (i.id === v.id ? { ...i, active: v.active } : i)));
      return { previous };
    },
    onError: (error, _v, context) => { client.setQueryData(key, context?.previous); notify(error.message); },
    onSettled: () => client.invalidateQueries({ queryKey: billingKeys.menu(s) }),
  });
}
