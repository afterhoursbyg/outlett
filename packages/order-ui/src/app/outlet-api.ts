import { postOperation } from "@outlett/api-client";
import type * as Operations from "@outlett/types/billing/orders";

export const switchSubOutletAction = (...args: Parameters<typeof Operations.switchSubOutletAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.switchSubOutletAction>>>("/api/billing/orders/switchSubOutletAction", args);
