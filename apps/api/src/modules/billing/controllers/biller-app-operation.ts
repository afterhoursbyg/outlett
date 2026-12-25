import { parseOperationInput } from "../../../server/operation-schema";
import { billerAppOperationSchemas } from "../schemas/biller-app-operation";
import { operationHandler } from "../../../server/http";
import * as operations from "../operations/biller-app";

export const POST = operationHandler({
  saveTableAction: async (rawArgs, rawForm) => {
    const { args, form } = parseOperationInput(billerAppOperationSchemas.saveTableAction, rawArgs, rawForm);
    return operations.saveTableAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null, form] as Parameters<typeof operations.saveTableAction>));
  },
  toggleTableAction: async (rawArgs) => {
    const { args } = parseOperationInput(billerAppOperationSchemas.toggleTableAction, rawArgs);
    return operations.toggleTableAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null] as Parameters<typeof operations.toggleTableAction>));
  },
  deleteTableAction: async (rawArgs) => {
    const { args } = parseOperationInput(billerAppOperationSchemas.deleteTableAction, rawArgs);
    return operations.deleteTableAction(...([args[0] ?? null, args[1] ?? null] as Parameters<typeof operations.deleteTableAction>));
  },
  saveBillingPermissionsAction: async (rawArgs) => {
    const { args } = parseOperationInput(billerAppOperationSchemas.saveBillingPermissionsAction, rawArgs);
    const [outletSlug, userId, role, permissions] = args;
    return operations.saveBillingPermissionsAction(outletSlug, userId, role, permissions as string[]);
  },
  changeAppPinAction: async (rawArgs) => {
    const { args } = parseOperationInput(billerAppOperationSchemas.changeAppPinAction, rawArgs);
    return operations.changeAppPinAction(...args);
  },
  setBillingRoleAction: async (rawArgs) => {
    const { args } = parseOperationInput(billerAppOperationSchemas.setBillingRoleAction, rawArgs);
    const [outletSlug, userId, role, permissions, subOutletId, pin] = args;
    return operations.setBillingRoleAction(outletSlug, userId, role, permissions as string[] | null, subOutletId, pin);
  },
});
