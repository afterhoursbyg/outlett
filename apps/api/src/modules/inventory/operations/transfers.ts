import { z } from "zod";
import { requireOutletContext } from "../../auth/session";
import { acceptTransfer, confirmReturn, rejectTransfer, respondToIssue, sendProductTransfer, sendToSubOutlet } from "../services/transfers";
import { subOutletTransferSchema } from "@outlett/validators/inventory";
import { runAction, zodMessage, type ActionState } from "../../../server/action-state";

function linesFrom(formData: FormData) {
  try { return JSON.parse(String(formData.get("lines") ?? "[]")); } catch { return []; }
}

export async function sendTransferAction(outletSlug: string, _: ActionState, formData: FormData): Promise<ActionState> {
  const { ctx } = await requireOutletContext(outletSlug, "outlet-stock");
  const parsed = subOutletTransferSchema.safeParse({ ...Object.fromEntries(formData), lines: linesFrom(formData) });
  if (!parsed.success) return { ok: false, message: zodMessage(parsed.error), at: Date.now() };
  return runAction(async () => {
    const result = await sendToSubOutlet(ctx, parsed.data);
    return result.duplicate ? "Already issued." : `${result.transferNo} sent to ${result.receiver} at ${result.destination}. It joins their stock when ${result.receiver} accepts it.`;
  });
}

/** Products from the selected sub-outlet to another sub-outlet; the receiver accepts or rejects. */
export async function sendProductTransferAction(outletSlug: string, _: ActionState, formData: FormData): Promise<ActionState> {
  const { ctx } = await requireOutletContext(outletSlug);
  const parsed = subOutletTransferSchema.safeParse({ ...Object.fromEntries(formData), lines: linesFrom(formData) });
  if (!parsed.success) return { ok: false, message: zodMessage(parsed.error), at: Date.now() };
  return runAction(async () => {
    const result = await sendProductTransfer(ctx, parsed.data);
    return result.duplicate ? "Already sent." : `${result.transferNo} sent to ${result.destination}. It joins their stock once they accept it.`;
  });
}

export async function acceptTransferAction(outletSlug: string, transferId: string) {
  const { ctx } = await requireOutletContext(outletSlug);
  return runAction(async () => {
    const result = await acceptTransfer(ctx, transferId);
    return `${result.transferNo} accepted and added to your stock.`;
  });
}

export async function rejectTransferAction(outletSlug: string, transferId: string, reason: string) {
  const { ctx } = await requireOutletContext(outletSlug);
  return runAction(async () => {
    const result = await rejectTransfer(ctx, transferId, reason);
    return `${result.transferNo} rejected. The stock went back to the sender.`;
  });
}

const rejectsSchema = z.array(z.object({ lineId: z.uuid(), qty: z.string().regex(/^\d{1,11}(\.\d{1,3})?$/, "Enter a valid quantity to reject") })).max(200);

/** The named receiver accepts an issue, rejecting some quantities (which wait as a return) if needed. */
export async function respondToIssueAction(outletSlug: string, transferId: string, rejects: unknown, reason?: string): Promise<ActionState> {
  const { ctx } = await requireOutletContext(outletSlug);
  const parsed = rejectsSchema.safeParse(rejects);
  if (!parsed.success || !z.uuid().safeParse(transferId).success) return { ok: false, message: parsed.error ? zodMessage(parsed.error) : "Invalid transfer.", at: Date.now() };
  return runAction(async () => {
    const r = await respondToIssue(ctx, transferId, parsed.data, reason);
    if (!r.returned) return `${r.transferNo} accepted and added to your stock.`;
    return r.accepted
      ? `${r.transferNo}: the rest is in your stock. The rejected items are waiting for the store to confirm the return.`
      : `${r.transferNo} rejected. The items are waiting for the store to confirm the return.`;
  });
}

/** Inventory manager, manager or owner: the rejected items came back (confirm) or did not (decline). */
export async function confirmReturnAction(outletSlug: string, transferId: string, confirm: boolean, note?: string): Promise<ActionState> {
  const { ctx } = await requireOutletContext(outletSlug);
  if (!z.uuid().safeParse(transferId).success) return { ok: false, message: "Invalid transfer.", at: Date.now() };
  return runAction(async () => {
    const r = await confirmReturn(ctx, transferId, confirm, note);
    return confirm ? `Return for ${r.transferNo} confirmed. The items are back in Outlet Store.` : `Return for ${r.transferNo} declined. The sub-outlet keeps the items.`;
  });
}
