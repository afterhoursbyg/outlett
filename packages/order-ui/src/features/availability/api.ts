import { postOperation } from "@outlett/api-client";
import type * as Operations from "@outlett/types/billing/orders";

export const setItemAvailabilityAction = (...args: Parameters<typeof Operations.setItemAvailabilityAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.setItemAvailabilityAction>>>("/api/billing/orders/setItemAvailabilityAction", args);
