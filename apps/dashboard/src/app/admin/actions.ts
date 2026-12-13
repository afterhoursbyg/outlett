import { postOperation } from "@outlett/api-client";
import type * as Operations from "@outlett/types/dashboard/admin";


export const createOutletWithOwner = (...args: Parameters<typeof Operations.createOutletWithOwner>) =>
  postOperation<Awaited<ReturnType<typeof Operations.createOutletWithOwner>>>("/api/dashboard/admin/createOutletWithOwner", args);

export const createOutletUser = (...args: Parameters<typeof Operations.createOutletUser>) =>
  postOperation<Awaited<ReturnType<typeof Operations.createOutletUser>>>("/api/dashboard/admin/createOutletUser", args);

export const setOutletStatus = (...args: Parameters<typeof Operations.setOutletStatus>) =>
  postOperation<Awaited<ReturnType<typeof Operations.setOutletStatus>>>("/api/dashboard/admin/setOutletStatus", args);
