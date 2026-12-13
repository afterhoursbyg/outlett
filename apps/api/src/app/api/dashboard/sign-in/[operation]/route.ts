import { ApiProblem, operationHandler } from "@/server/http";
import * as operations from "@/server/operations/dashboard/sign-in";

export const POST = operationHandler({
  checkOutletCode: async (args) => {
    if (args.length !== 1 || typeof args[0] !== "string") throw new ApiProblem(400, "Invalid request arguments.");
    return operations.checkOutletCode(...([args[0] ?? null] as Parameters<typeof operations.checkOutletCode>));
  },
  resolveSignedInDestination: async (args) => {
    if (args.length !== 1 || typeof args[0] !== "string") throw new ApiProblem(400, "Invalid request arguments.");
    return operations.resolveSignedInDestination(...([args[0] ?? null] as Parameters<typeof operations.resolveSignedInDestination>));
  },
});
