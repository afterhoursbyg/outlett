import { postOperation } from "@outlett/api-client";
import type * as Operations from "@outlett/types/dashboard/admin";


export const createOutletWithOwner = (...args: Parameters<typeof Operations.createOutletWithOwner>) =>
  postOperation<Awaited<ReturnType<typeof Operations.createOutletWithOwner>>>("/api/dashboard/admin/createOutletWithOwner", args);

export const createOutletUser = (...args: Parameters<typeof Operations.createOutletUser>) =>
  postOperation<Awaited<ReturnType<typeof Operations.createOutletUser>>>("/api/dashboard/admin/createOutletUser", args);

export const suspendOutlet = (...args: Parameters<typeof Operations.suspendOutlet>) =>
  postOperation<Awaited<ReturnType<typeof Operations.suspendOutlet>>>("/api/dashboard/admin/suspendOutlet", args);
