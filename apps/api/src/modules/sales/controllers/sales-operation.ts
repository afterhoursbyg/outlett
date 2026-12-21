import { parseOperationInput } from "../../../server/operation-schema";
import { salesOperationSchemas } from "../schemas/sales-operation";
import { operationHandler } from "../../../server/http";
import * as operations from "../operations/sales";

export const POST = operationHandler({
  saveSaleAction: async (rawArgs, rawForm) => {
    const { args, form } = parseOperationInput(salesOperationSchemas.saveSaleAction, rawArgs, rawForm);
    return operations.saveSaleAction(...([args[0] ?? null, args[1] ?? null, form] as Parameters<typeof operations.saveSaleAction>));
  },
  decideSaleRequestAction: async (rawArgs) => {
    const { args } = parseOperationInput(salesOperationSchemas.decideSaleRequestAction, rawArgs);
    return operations.decideSaleRequestAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null, args[3] ?? undefined] as Parameters<typeof operations.decideSaleRequestAction>));
  },
});
