import { ApiProblem, operationHandler } from "@/server/http";
import * as operations from "@/server/operations/billing/sign-in";
import { isBillingAppMode } from "@outlett/auth/billing-permissions";

export const POST = operationHandler({
  checkOutletCode: async (args) => {
    if (args.length !== 1 || typeof args[0] !== "string") throw new ApiProblem(400, "Invalid request arguments.");
    return operations.checkOutletCode(...([args[0] ?? null] as Parameters<typeof operations.checkOutletCode>));
  },
  resolveSignedInDestination: async (args) => {
    if (args.length !== 2 || typeof args[0] !== "string" || !isBillingAppMode(args[1])) throw new ApiProblem(400, "Invalid request arguments.");
    return operations.resolveSignedInDestination(args[0], args[1]);
  },
});
