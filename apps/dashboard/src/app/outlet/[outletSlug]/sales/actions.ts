import { postOperation } from "@outlett/api-client";
import type * as Operations from "@outlett/types/dashboard/sales";


export const saveSaleAction = (...args: Parameters<typeof Operations.saveSaleAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.saveSaleAction>>>("/api/dashboard/sales/saveSaleAction", args);

export const decideSaleRequestAction = (...args: Parameters<typeof Operations.decideSaleRequestAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.decideSaleRequestAction>>>("/api/dashboard/sales/decideSaleRequestAction", args);
