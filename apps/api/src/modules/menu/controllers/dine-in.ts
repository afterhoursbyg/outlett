import { isDineInOrigin } from "../../../server/api-origin";
import { limitRequestBody } from "../../../server/request-body";
import { notifyBillingChange } from "../../billing/changes";
import { submitGuestRequest } from "../../billing/services/dine-in-ordering";
import { z } from "zod";
import { ApiProblem, missing, respond } from "../../../server/http";
import { getDineInMenu, getDineInOrderingStatus } from "../services/dine-in-menu";

export function GET(_request: Request, { params }: { params: { tableId: string } }) {
  return respond(async () => {
    const table = z.uuid().safeParse(params.tableId);
    if (!table.success) missing();
    const menu = await getDineInMenu(table.data);
    if (!menu) missing();
    return menu;
  });
}

export function GET_STATUS(_request: Request, { params }: { params: { tableId: string } }) {
  return respond(async () => {
    const table = z.uuid().safeParse(params.tableId);
    if (!table.success) missing();
    const status = await getDineInOrderingStatus(table.data);
    if (!status) missing();
    return status;
  });
}

const uuid = z.uuid().transform((value) => value.toLowerCase());
const requestSchema = z.object({
  token: z.string().regex(/^[a-f0-9]{64}$/),
  requestId: uuid,
  items: z.array(z.object({ menuItemId: uuid, variantId: uuid.optional(), qty: z.number().int().min(1).max(20) }).strict()).min(1).max(50),
}).strict().refine(({ items }) => new Set(items.map(({ menuItemId, variantId }) => `${menuItemId}:${variantId ?? ""}`)).size === items.length);

export function POST(request: Request, { params }: { params: { tableId: string; operation: string } }) {
  return respond(async () => {
    const table = z.uuid().safeParse(params.tableId);
    if (!table.success) missing();
    if (!isDineInOrigin(request.headers.get("origin"))) throw new ApiProblem(403, "Open the dine-in menu to continue.");
    if (!request.headers.get("content-type")?.startsWith("application/json")) throw new ApiProblem(415, "Expected JSON.");
    const bounded = await limitRequestBody(request, 16 * 1024);
    if (!bounded) throw new ApiProblem(413, "This request is too large.");
    const body: unknown = await bounded.json().catch(() => null);
    if (params.operation === "request") {
      const input = requestSchema.safeParse(body);
      if (!input.success) throw new ApiProblem(400, "Check the items and quantities in your request.");
      const result = await submitGuestRequest(table.data.toLowerCase(), input.data.token, input.data.requestId, input.data.items);
      notifyBillingChange(result.outletId, "orders");
      return { ok: true };
    }
    missing();
  });
}
