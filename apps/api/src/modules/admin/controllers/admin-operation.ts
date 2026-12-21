import { parseOperationInput } from "../../../server/operation-schema";
import { adminOperationSchemas } from "../schemas/admin-operation";
import { operationHandler } from "../../../server/http";
import * as operations from "../operations/admin";

export const POST = operationHandler({
  createOutletWithOwner: async (rawArgs, rawForm) => {
    const { args, form } = parseOperationInput(adminOperationSchemas.createOutletWithOwner, rawArgs, rawForm);
    return operations.createOutletWithOwner(...([args[0] ?? null, form] as Parameters<typeof operations.createOutletWithOwner>));
  },
  createOutletUser: async (rawArgs, rawForm) => {
    const { args, form } = parseOperationInput(adminOperationSchemas.createOutletUser, rawArgs, rawForm);
    return operations.createOutletUser(...([args[0] ?? null, form] as Parameters<typeof operations.createOutletUser>));
  },
  setOutletStatus: async (rawArgs) => {
    const { args } = parseOperationInput(adminOperationSchemas.setOutletStatus, rawArgs);
    const [outletId, status] = args;
    return operations.setOutletStatus(outletId, status);
  },
});
