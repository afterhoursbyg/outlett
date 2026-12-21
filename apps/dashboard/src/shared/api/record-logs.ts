import { postOperation } from "@outlett/api-client";
import type * as Operations from "@outlett/types/dashboard/inventory";

export const loadRecordLogsAction = (...args: Parameters<typeof Operations.loadRecordLogsAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.loadRecordLogsAction>>>("/api/dashboard/inventory/loadRecordLogsAction", args);
