import { parseOperationInput } from "../../../server/operation-schema";
import { signInOperationSchemas } from "../schemas/sign-in-operation";
import { limitOutletLookup } from "../services/outlet-lookup-limit";
import { operationHandler } from "../../../server/http";
import * as operations from "../operations/dashboard-sign-in";

export const POST = operationHandler({
  checkOutletCode: async (rawArgs, rawForm, request) => {
    await limitOutletLookup(request.headers);
    const { args } = parseOperationInput(signInOperationSchemas.checkOutletCode, rawArgs);
    return operations.checkOutletCode(...([args[0] ?? null] as Parameters<typeof operations.checkOutletCode>));
  },
  resolveSignedInDestination: async (rawArgs) => {
    const { args } = parseOperationInput(signInOperationSchemas.resolveSignedInDestination, rawArgs);
    return operations.resolveSignedInDestination(...([args[0] ?? null] as Parameters<typeof operations.resolveSignedInDestination>));
  },
});
