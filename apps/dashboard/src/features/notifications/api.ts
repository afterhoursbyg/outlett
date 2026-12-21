import { postOperation } from "@outlett/api-client";
import type * as Operations from "@outlett/types/dashboard/inventory";

export const getNotificationsAction = (...args: Parameters<typeof Operations.getNotificationsAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.getNotificationsAction>>>("/api/dashboard/inventory/getNotificationsAction", args);
