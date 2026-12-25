import type { BillingPermission } from "./billing-permissions";
import { can, type AppRole, type Permission } from "./permissions";

export type RequestContext = {
  userId: string;
  outletId: string;
  /** The sub-outlet (area) the request works in: stock, purchases, wastage, transfers and closing are scoped to it. */
  subOutletId: string;
  dineInEnabled?: boolean;
  role: AppRole;
  allowedOutletIds: readonly string[];
  isPlatformAdmin: boolean;
  /** Billing app permissions in force for this person (per-person for billers and waiters). */
  billingPermissions?: readonly BillingPermission[];
  adminReason?: string;
  ipAddress?: string;
  userAgent?: string;
};

export class ServiceError extends Error {}

export function assertOutletAccess(ctx: RequestContext, outletId: string) {
  if (!ctx.isPlatformAdmin && !ctx.allowedOutletIds.includes(outletId)) {
    throw new ServiceError("You do not have access to this outlet.");
  }
  if (ctx.isPlatformAdmin && !ctx.adminReason?.trim()) {
    throw new ServiceError("Platform admin actions require a reason.");
  }
}

/** Every service write calls this first: outlet scope, then the role permission. */
export function authorize(ctx: RequestContext, permission: Permission) {
  assertOutletAccess(ctx, ctx.outletId);
  if (!can(ctx.role, permission)) throw new ServiceError("You do not have permission to do that.");
}

/** Read-only check: platform admins may read without a reason. */
export function authorizeRead(ctx: RequestContext, permission: Permission) {
  if (!ctx.isPlatformAdmin && !ctx.allowedOutletIds.includes(ctx.outletId)) throw new ServiceError("You do not have access to this outlet.");
  if (!can(ctx.role, permission)) throw new ServiceError("You do not have permission to view that.");
}

/** Read check that passes when the role holds any one of the permissions. */
export function authorizeReadAny(ctx: RequestContext, permissions: readonly Permission[]) {
  if (!ctx.isPlatformAdmin && !ctx.allowedOutletIds.includes(ctx.outletId)) throw new ServiceError("You do not have access to this outlet.");
  if (!permissions.some((p) => can(ctx.role, p))) throw new ServiceError("You do not have permission to view that.");
}

/** Billing writes: outlet scope, then the person's own billing permission. Platform admins never bill. */
export function authorizeBilling(ctx: RequestContext, permission: BillingPermission) {
  if (ctx.isPlatformAdmin || !ctx.allowedOutletIds.includes(ctx.outletId)) throw new ServiceError("You do not have access to billing in this outlet.");
  if (!ctx.billingPermissions?.includes(permission)) throw new ServiceError("Ask the owner to grant this permission in Dashboard → Billing.");
}

/** True when the person can use the billing app at all. */
export function canBill(ctx: RequestContext, permission?: BillingPermission) {
  if (ctx.isPlatformAdmin) return false;
  return permission ? !!ctx.billingPermissions?.includes(permission) : (ctx.billingPermissions?.length ?? 0) > 0;
}
