import { z } from "zod";
import { operationHandler } from "../../../server/http";
import { operationInput, parseOperationInput } from "../../../server/operation-schema";
import { notifyBillingChange } from "../changes";
import { requireBillingContext } from "../context";
import { reviewGuestRequest, setGuestOrdering } from "../services/dine-in-ordering";

const billingMode = z.enum(["pos", "captain"]);
const toggle = operationInput(z.tuple([z.string(), z.uuid(), z.boolean(), billingMode]));
const review = operationInput(z.tuple([z.string(), z.uuid(), z.uuid().transform((value) => value.toLowerCase()), z.boolean(), billingMode]));

export const POST = operationHandler({
  unlock: async (rawArgs) => {
    const { args: [slug, tableId, enabled, mode] } = parseOperationInput(toggle, rawArgs);
    const { ctx } = await requireBillingContext(slug, mode);
    await setGuestOrdering(ctx, tableId, enabled);
    notifyBillingChange(ctx.outletId, "orders");
    return { ok: true };
  },
  review: async (rawArgs) => {
    const { args: [slug, tableId, requestId, approve, mode] } = parseOperationInput(review, rawArgs);
    const { ctx } = await requireBillingContext(slug, mode);
    const data = await reviewGuestRequest(ctx, tableId, requestId, approve);
    notifyBillingChange(ctx.outletId, "orders");
    return { ok: true, data };
  },
});
