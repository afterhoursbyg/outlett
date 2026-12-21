import { ServiceError } from "@outlett/auth/context";
import { requireOutletContext } from "../../auth/session";
import { createAndPostPurchase, editPurchaseDay, getPurchaseDayLines, getPurchaseDayLogs, listPurchaseArchives } from "../services/purchases";
import { purchaseDayEditSchema, purchaseSchema } from "@outlett/validators/inventory";
import { runAction, zodMessage, type ActionState } from "../../../server/action-state";

export async function postPurchaseAction(outletSlug: string, _: ActionState, formData: FormData): Promise<ActionState> {
  const { ctx } = await requireOutletContext(outletSlug, "outlet-stock");
  let lines: unknown = [];
  try { lines = JSON.parse(String(formData.get("lines") ?? "[]")); } catch { /* validated below */ }
  const parsed = purchaseSchema.safeParse({ ...Object.fromEntries(formData), lines });
  if (!parsed.success) return { ok: false, message: zodMessage(parsed.error), at: Date.now() };
  return runAction(async () => {
    const result = await createAndPostPurchase(ctx, parsed.data);
    if (result.duplicate) return "This purchase was already posted.";
    const count = `${parsed.data.lines.length} item${parsed.data.lines.length === 1 ? "" : "s"}`;
    return result.issued ? `Purchase of ${count} posted to Outlet Store and sent to ${result.issued.receiver} at ${result.issued.destination} (${result.issued.transferNo}). It joins their stock when they accept it.` : `Purchase of ${count} posted to Outlet Store stock.`;
  });
}

export async function editPurchaseDayAction(outletSlug: string, date: string, lines: unknown): Promise<ActionState> {
  const { ctx } = await requireOutletContext(outletSlug, "outlet-stock");
  const parsed = purchaseDayEditSchema.safeParse({ date, lines });
  if (!parsed.success) return { ok: false, message: zodMessage(parsed.error), at: Date.now() };
  return runAction(async () => {
    const result = await editPurchaseDay(ctx, parsed.data);
    return result.changed ? "Purchase updated and stock corrected." : "Nothing was changed.";
  });
}

export async function loadPurchaseDayLinesAction(outletSlug: string, date: string) {
  const { ctx } = await requireOutletContext(outletSlug, "outlet-stock");
  try { return { ok: true as const, lines: await getPurchaseDayLines(ctx, date) }; }
  catch (error) { return { ok: false as const, message: error instanceof ServiceError ? error.message : "Could not load the purchases." }; }
}

export async function loadPurchaseDayLogsAction(outletSlug: string, date: string, archiveId?: string) {
  const { ctx } = await requireOutletContext(outletSlug, "outlet-stock");
  try {
    const archive = archiveId && (await listPurchaseArchives(ctx)).find((location) => location.id === archiveId);
    if (archiveId && !archive) return { ok: false as const, message: "Purchase archive not found." };
    return { ok: true as const, logs: await getPurchaseDayLogs(archive ? { ...ctx, subOutletId: archive.id } : ctx, date) };
  }
  catch (error) { return { ok: false as const, message: error instanceof ServiceError ? error.message : "Could not load the logs." }; }
}
