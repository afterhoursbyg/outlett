import type { AppRole } from "./permissions";

/**
 * What a person may do in the billing app. Unlike dashboard permissions (fixed per role),
 * staff receive them from the owner in Billing. Dashboard billing services can also be used by owners and managers.
 */
export const BILLING_PERMISSIONS = [
  { key: "order:take", label: "Take orders", description: "Open dine-in orders, add items and send KOTs to the kitchen." },
  { key: "bill:generate", label: "Generate bills", description: "Print the bill for a running order." },
  { key: "bill:settle", label: "Settle bills", description: "Take payment (Cash, UPI, Card, Other) and close the bill." },
  { key: "bill:edit", label: "Edit orders after KOT", description: "Change quantities or remove items already sent to the kitchen, and reopen a printed bill." },
  { key: "bill:discount", label: "Give discounts", description: "Apply a discount to a bill." },
  { key: "bill:cancel", label: "Cancel orders", description: "Cancel a whole order or bill, with a reason." },
  { key: "menu:onoff", label: "Turn menu items on and off", description: "Mark an item as unavailable (or available again) from the billing app." },
  { key: "bill:reports", label: "View bills and reports", description: "See every bill of the day, totals by payment mode and the item, category and staff reports." },
] as const;

const PICKUP_AND_DELIVERY = ["order:pickup", "order:delivery"] as const;
type ConfigurableBillingPermission = (typeof BILLING_PERMISSIONS)[number]["key"];
export type BillingPermission = ConfigurableBillingPermission | (typeof PICKUP_AND_DELIVERY)[number];

export const ORDER_TYPE_PERMISSION = {
  DINE_IN: "order:take",
  TAKEAWAY: "order:pickup",
  DELIVERY: "order:delivery",
} as const;

const ALL = BILLING_PERMISSIONS.map((p) => p.key);
export const BILLING_ROLES = ["BILLER", "WAITER"] as const;
export type BillingRole = (typeof BILLING_ROLES)[number];
export const isBillingRole = (role: string): role is BillingRole => (BILLING_ROLES as readonly string[]).includes(role);

export const BILLING_APP_ROLES = { captain: "WAITER", pos: "BILLER" } as const;
export type BillingAppMode = keyof typeof BILLING_APP_ROLES;
export const isBillingAppMode = (mode: unknown): mode is BillingAppMode => mode === "captain" || mode === "pos";

export function canUseBillingApp(role: string, allowed: readonly BillingPermission[] | undefined, mode?: BillingAppMode) {
  const hasAccess = mode === "captain"
    ? parseBillingPermissions(allowed ?? []).length > 0
    : !!allowed?.length;
  return hasAccess && (role === "STAFF" || (isBillingRole(role) && (mode === undefined || role === BILLING_APP_ROLES[mode])));
}

/** Baseline permissions for dashboard services. Staff require an explicit grant. */
export function defaultBillingPermissions(role: AppRole | string): BillingPermission[] {
  if (role === "OWNER" || role === "MANAGER") return [...ALL, ...PICKUP_AND_DELIVERY];
  return [];
}

/** The permissions in force for the membership. */
export function effectiveBillingPermissions(role: AppRole | string, stored: readonly string[] | null | undefined): BillingPermission[] {
  if (role !== "STAFF" && !isBillingRole(role)) return defaultBillingPermissions(role);
  const permissions = parseBillingPermissions(stored ?? []);
  const hadPickupOrDelivery = PICKUP_AND_DELIVERY.some((permission) => stored?.includes(permission));
  if (role !== "WAITER" && (permissions.length > 0 || hadPickupOrDelivery)) {
    return [...permissions, ...PICKUP_AND_DELIVERY];
  }
  return permissions;
}

export function parseBillingPermissions(values: readonly unknown[]): ConfigurableBillingPermission[] {
  return ALL.filter((k) => values.includes(k));
}
