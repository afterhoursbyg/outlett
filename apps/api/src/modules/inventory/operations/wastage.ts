import { requireOutletContext } from "../../auth/session";
import { decideWastage, logWastage } from "../services/wastage";
import { wastageSchema } from "@outlett/validators/inventory";
import { runAction, zodMessage, type ActionState } from "../../../server/action-state";

export async function logWastageAction(outletSlug: string, _: ActionState, formData: FormData): Promise<ActionState> {
  const { ctx } = await requireOutletContext(outletSlug);
  const parsed = wastageSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, message: zodMessage(parsed.error), at: Date.now() };
  return runAction(async () => {
    const result = await logWastage(ctx, parsed.data);
    if (result.status === "DUPLICATE") return "This entry was already saved.";
    // Staff never see money, so their message talks about approval only.
    if (result.staffRequest) return "Sent for approval. An inventory manager, manager or owner checks it before anything leaves your stock.";
    return result.status === "PENDING_APPROVAL" ? "Saved. The value is above the approval threshold, so an owner must approve it before stock moves." : "Wastage posted.";
  });
}

export async function decideWastageAction(outletSlug: string, wastageId: string, approve: boolean) {
  const { ctx } = await requireOutletContext(outletSlug);
  return runAction(async () => {
    await decideWastage(ctx, wastageId, approve);
    return approve ? "Approved and posted." : "Rejected. No stock moved.";
  });
}
