export type AppRole = "PLATFORM_ADMIN" | "OWNER" | "MANAGER" | "INVENTORY_MANAGER" | "ACCOUNTANT" | "BILLER" | "WAITER" | "STAFF";

export type Permission =
  | "outlet:manage"
  | "suboutlet:manage"
  | "staff:manage"
  | "item:write"
  | "inventory:catalog:write"
  | "supplier:write"
  | "purchase:post"
  | "purchase:read"
  | "purchase:edit"
  | "supplier:read"
  | "salary:manage"
  | "salary:set"
  | "salary:approve"
  /** See your own salary, month by month (read only). */
  | "salary:self"
  | "transfer:send"
  | "transfer:accept"
  | "wastage:write"
  /** Report wastage for approval only: nothing leaves stock until an inventory manager, manager or owner approves. */
  | "wastage:request"
  | "approval:approve"
  | "count:submit"
  | "closing:submit"
  | "closing:unlock"
  | "stock:read"
  /** Costs and values of stock (avg cost, amounts, stock value). Without it, stock is shown as quantities only. */
  | "stock:cost"
  | "reports:read"
  /** Enter a sub-outlet's daily sale, and request changes to a saved one. */
  | "sale:write"
  | "sale:read"
  /** Approve or reject changes to a saved sale (the accountant). */
  | "sale:approve"
  | "audit:read";

const all: Permission[] = ["outlet:manage", "suboutlet:manage", "staff:manage", "item:write", "inventory:catalog:write", "supplier:write", "supplier:read", "purchase:post", "purchase:read", "salary:manage", "salary:set", "salary:approve", "salary:self", "transfer:send", "transfer:accept", "wastage:write", "wastage:request", "approval:approve", "count:submit", "closing:submit", "closing:unlock", "stock:read", "stock:cost", "reports:read", "audit:read", "sale:write", "sale:read", "sale:approve"];

const permissions: Record<AppRole, ReadonlySet<Permission>> = {
  PLATFORM_ADMIN: new Set(all),
  /** Owners propose salary changes; only the accountant approves them. Only owners can edit a purchase after it is saved. */
  /** Only the accountant approves salary changes and sale edits, so owners propose rather than approve them. */
  // Owners aren't on the payroll, so they have no personal salary page (salary:self).
  OWNER: new Set<Permission>([...all.filter((p) => p !== "outlet:manage" && p !== "salary:approve" && p !== "sale:approve" && p !== "salary:self"), "purchase:edit"]),
  MANAGER: new Set(["item:write", "inventory:catalog:write", "supplier:write", "purchase:post", "transfer:send", "transfer:accept", "wastage:write", "count:submit", "closing:submit", "stock:read", "stock:cost", "reports:read", "sale:write", "sale:read", "salary:self"]),
  /** Inventory catalog, stock, outlet purchases, transfers, wastage and daily closing. Large write-offs still wait for an owner's approval. */
  INVENTORY_MANAGER: new Set(["inventory:catalog:write", "stock:read", "stock:cost", "purchase:post", "transfer:send", "transfer:accept", "wastage:write", "closing:submit", "count:submit", "salary:self"]),
  /** Views purchases and vendors (read only) and handles staff salaries; no access to stock, transfers or reports. */
  ACCOUNTANT: new Set(["purchase:read", "supplier:read", "salary:manage", "salary:approve", "sale:read", "sale:approve"]),
  /** Billers, waiters and staff see the stock quantities of their own sub-outlet only: no prices or values. */
  BILLER: new Set(["stock:read", "sale:write", "sale:read", "salary:self"]),
  WAITER: new Set(["stock:read", "salary:self"]),
  STAFF: new Set(["stock:read", "wastage:request", "salary:self"]),
};

/** Roles that work in one assigned sub-outlet and cannot open any other. Every other role sees all sub-outlets. */
export const SUB_OUTLET_ROLES = ["BILLER", "WAITER", "STAFF"] as const;

export function isSubOutletRole(role: string): role is (typeof SUB_OUTLET_ROLES)[number] {
  return (SUB_OUTLET_ROLES as readonly string[]).includes(role);
}

export function inventoryItemWritePermission(kind: "RAW_MATERIAL" | "PRODUCT"): Permission {
  return kind === "PRODUCT" ? "item:write" : "inventory:catalog:write";
}

export function can(role: AppRole, permission: Permission) {
  return permissions[role].has(permission);
}

export function canAny(role: AppRole, list: readonly Permission[]) {
  return list.some((p) => can(role, p));
}

export const roleLabels: Record<Exclude<AppRole, "PLATFORM_ADMIN">, string> = {
  OWNER: "Owner",
  MANAGER: "Manager",
  INVENTORY_MANAGER: "Inventory Manager",
  ACCOUNTANT: "Accountant",
  BILLER: "Biller",
  WAITER: "Captain",
  STAFF: "Staff",
};

/** Display name for any role value, e.g. INVENTORY_MANAGER -> "Inventory Manager". */
export function roleLabel(role: string) {
  // Older log entries still carry the role's previous name.
  if (role === "CASHIER") return roleLabels.BILLER;
  return role === "PLATFORM_ADMIN" ? "Platform Admin" : (roleLabels as Record<string, string>)[role] ?? role;
}

export function canDecideWastage(role: AppRole, staffRequest: boolean) {
  return staffRequest ? can(role, "wastage:write") : can(role, "approval:approve");
}
