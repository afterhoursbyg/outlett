import { ServiceError } from "@outlett/auth/context";
import { requireOutletContext, requirePlatformAdmin } from "../../auth/session";
import { getRecordLogs, type RecordKind } from "../services/record-logs";

/** Change history for one record, for the Logs side panel. Read-only, so platform admins may open it too. */
export async function loadRecordLogsAction(outletSlug: string, kind: RecordKind, id: string) {
  const ctx = kind === "outlet"
    ? await requirePlatformAdmin().then((session) => ({
        outletId: id, allowedOutletIds: [id], subOutletId: "", userId: session.user.id,
        role: "PLATFORM_ADMIN" as const, isPlatformAdmin: true,
      }))
    : (await requireOutletContext(outletSlug)).ctx;
  try { return { ok: true as const, logs: await getRecordLogs(ctx, kind, id) }; }
  catch (error) { return { ok: false as const, message: error instanceof ServiceError ? error.message : "Could not load the logs." }; }
}
