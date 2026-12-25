import { parseOperationInput } from "../../../server/operation-schema";
import { billingSignInOperationSchemas } from "../schemas/billing-sign-in-operation";
import { limitOutletLookup } from "../services/outlet-lookup-limit";
import { operationHandler } from "../../../server/http";
import * as operations from "../operations/billing-sign-in";

export const POST = operationHandler({
  checkOutletCode: async (rawArgs, rawForm, request) => {
    await limitOutletLookup(request.headers);
    const { args } = parseOperationInput(billingSignInOperationSchemas.checkOutletCode, rawArgs);
    return operations.checkOutletCode(...([args[0] ?? null] as Parameters<typeof operations.checkOutletCode>));
  },
  resolveSignedInDestination: async (rawArgs) => {
    const { args } = parseOperationInput(billingSignInOperationSchemas.resolveSignedInDestination, rawArgs);
    return operations.resolveSignedInDestination(args[0], args[1], args[2]);
  },
});
