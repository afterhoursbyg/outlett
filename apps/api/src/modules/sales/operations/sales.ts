import { z } from "zod";

import { formatDate, formatINR } from "@core/lib/format";
import { ServiceError } from "@outlett/auth/context";
import { requireOutletContext } from "../../auth/session";
import { decideSaleRequest, saveSale } from "../services/sales";
import { saleSchema } from "@outlett/validators/sales";

import type { ActionState } from "../../../server/action-state";

async function run(fn: () => Promise<string>): Promise<ActionState> {
  try {
    const message = await fn();
    return { ok: true, message, at: Date.now() };
  } catch (error) {
    if (error instanceof ServiceError) return { ok: false, message: error.message, at: Date.now() };
    console.error(error);
    return { ok: false, message: "Something went wrong. Nothing was saved.", at: Date.now() };
  }
}

/** Records the day's sale, or sends a change to a saved day to the accountant. */
export async function saveSaleAction(outletSlug: string, _: ActionState, formData: FormData): Promise<ActionState> {
  const { ctx } = await requireOutletContext(outletSlug);
  const parsed = saleSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Check the form and try again.", at: Date.now() };
  return run(async () => {
    const r = await saveSale(ctx, parsed.data);
    return r.mode === "recorded"
      ? `Sale of ${formatINR(r.total, true)} for ${formatDate(parsed.data.saleDate)} saved for ${r.where}.`
      : `Change to ${formatDate(parsed.data.saleDate)} (${formatINR(r.total, true)}) sent to the accountant for approval. The saved figures stay until it is approved.`;
  });
}

/** The accountant's decision on a sale change. */
export async function decideSaleRequestAction(outletSlug: string, requestId: string, approve: boolean, note?: string): Promise<ActionState> {
  const { ctx } = await requireOutletContext(outletSlug);
  if (!z.uuid().safeParse(requestId).success) return { ok: false, message: "Invalid request.", at: Date.now() };
  return run(async () => {
    const r = await decideSaleRequest(ctx, requestId, approve, note);
    return approve ? `Change to ${formatDate(r.saleDate)} approved. The sale now shows the new figures.` : `Change to ${formatDate(r.saleDate)} rejected. The saved figures stay.`;
  });
}
