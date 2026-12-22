import { ApiError, apiJson } from "@outlett/api-client";
import type { BillingAppMode } from "@outlett/auth/billing-permissions";
import type { BillingSession } from "./outlet-session";

/**
 * Every key starts with the outlet and sub-outlet, so switching sub-outlet never shows another one's data.
 * "orders" keys change with every KOT, bill or payment; "menu" keys only when the menu changes.
 */
export const billingKeys = {
  session: (outletSlug: string, mode: BillingAppMode) => ["session", outletSlug, mode] as const,
  outlet: (outletSlug: string) => ["billing", outletSlug] as const,
  all: (s: Scope) => [...billingKeys.outlet(s.outletSlug), s.subOutlet.id] as const,
  orders: (s: Scope) => [...billingKeys.all(s), "orders"] as const,
  floor: (s: Scope) => [...billingKeys.orders(s), "floor"] as const,
  live: (s: Scope) => [...billingKeys.orders(s), "live"] as const,
  order: (s: Scope, id: string) => [...billingKeys.orders(s), "detail", id] as const,
  bills: (s: Scope, date: string) => [...billingKeys.orders(s), "bills", date] as const,
  menu: (s: Scope) => [...billingKeys.all(s), "menu"] as const,
  menuList: (s: Scope) => [...billingKeys.menu(s), "list"] as const,
  availability: (s: Scope) => [...billingKeys.menu(s), "availability"] as const,
};
export type Scope = Pick<BillingSession, "outletSlug" | "subOutlet">;

export async function getOutletJson<T>(outletSlug: string, path: string, signal?: AbortSignal): Promise<T> {
  try {
    return await apiJson<T>(`/api/outlet/${encodeURIComponent(outletSlug)}/${path}`, { signal });
  } catch (error) {
    if (error instanceof ApiError && error.destination) window.location.replace(error.destination);
    throw error;
  }
}
