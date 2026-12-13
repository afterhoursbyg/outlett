import { ApiProblem, operationHandler } from "@/server/http";
import * as operations from "@/server/operations/dashboard/admin";

export const POST = operationHandler({
  createOutletWithOwner: async (args, form) => {
    if (args.length !== 2 || !form) throw new ApiProblem(400, "Invalid request arguments.");
    return operations.createOutletWithOwner(...([args[0] ?? null, form] as Parameters<typeof operations.createOutletWithOwner>));
  },
  createOutletUser: async (args, form) => {
    if (args.length !== 2 || !form) throw new ApiProblem(400, "Invalid request arguments.");
    return operations.createOutletUser(...([args[0] ?? null, form] as Parameters<typeof operations.createOutletUser>));
  },
  setOutletStatus: async (args) => {
    const [outletId, status] = args;
    if (args.length !== 2 || typeof outletId !== "string" || typeof status !== "string") {
      throw new ApiProblem(400, "Invalid request arguments.");
    }
    return operations.setOutletStatus(outletId, status);
  },
});
