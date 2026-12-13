import { ApiProblem, operationHandler } from "@/server/http";
import * as operations from "@/server/operations/dashboard/sales";

export const POST = operationHandler({
  saveSaleAction: async (args, form) => {
    if (args.length !== 3 || typeof args[0] !== "string" || !form) throw new ApiProblem(400, "Invalid request arguments.");
    return operations.saveSaleAction(...([args[0] ?? null, args[1] ?? null, form] as Parameters<typeof operations.saveSaleAction>));
  },
  decideSaleRequestAction: async (args) => {
    if (args.length < 3 || args.length > 4 || typeof args[0] !== "string" || typeof args[1] !== "string" || typeof args[2] !== "boolean" || typeof args[3] !== "string" && args[3] != null) throw new ApiProblem(400, "Invalid request arguments.");
    return operations.decideSaleRequestAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null, args[3] ?? undefined] as Parameters<typeof operations.decideSaleRequestAction>));
  },
}, true);
