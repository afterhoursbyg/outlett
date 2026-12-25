import { postOperation } from "@outlett/api-client";
import type * as Operations from "@outlett/types/dashboard/biller-app";


export const saveTableAction = (...args: Parameters<typeof Operations.saveTableAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.saveTableAction>>>("/api/dashboard/biller-app/saveTableAction", args);

export const toggleTableAction = (...args: Parameters<typeof Operations.toggleTableAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.toggleTableAction>>>("/api/dashboard/biller-app/toggleTableAction", args);

export const deleteTableAction = (...args: Parameters<typeof Operations.deleteTableAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.deleteTableAction>>>("/api/dashboard/biller-app/deleteTableAction", args);

export const saveBillingPermissionsAction = (...args: Parameters<typeof Operations.saveBillingPermissionsAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.saveBillingPermissionsAction>>>("/api/dashboard/biller-app/saveBillingPermissionsAction", args);

export const setBillingRoleAction = (...args: Parameters<typeof Operations.setBillingRoleAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.setBillingRoleAction>>>("/api/dashboard/biller-app/setBillingRoleAction", args);

export const changeAppPinAction = (...args: Parameters<typeof Operations.changeAppPinAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.changeAppPinAction>>>("/api/dashboard/biller-app/changeAppPinAction", args);
