import { parseOperationInput } from "../../../server/operation-schema";
import { billingOrdersOperationSchemas } from "../schemas/billing-orders-operation";
import { operationHandler } from "../../../server/http";
import * as operations from "../operations/orders";

export const POST = operationHandler({
  billItemsAction: async (rawArgs) => {
    const { args: [outletSlug, payload] } = parseOperationInput(billingOrdersOperationSchemas.billItemsAction, rawArgs);
    return operations.billItemsAction(outletSlug, payload);
  },
  sendKotAction: async (rawArgs) => {
    const { args } = parseOperationInput(billingOrdersOperationSchemas.sendKotAction, rawArgs);
    return operations.sendKotAction(...([args[0] ?? null, args[1] ?? null] as Parameters<typeof operations.sendKotAction>));
  },
  updateDetailsAction: async (rawArgs) => {
    const { args } = parseOperationInput(billingOrdersOperationSchemas.updateDetailsAction, rawArgs);
    return operations.updateDetailsAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null] as Parameters<typeof operations.updateDetailsAction>));
  },
  shiftTableAction: async (rawArgs) => {
    const { args } = parseOperationInput(billingOrdersOperationSchemas.shiftTableAction, rawArgs);
    return operations.shiftTableAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null] as Parameters<typeof operations.shiftTableAction>));
  },
  changeItemAction: async (rawArgs) => {
    const { args } = parseOperationInput(billingOrdersOperationSchemas.changeItemAction, rawArgs);
    return operations.changeItemAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null, args[3] ?? null] as Parameters<typeof operations.changeItemAction>));
  },
  packingAction: async (rawArgs) => {
    const { args } = parseOperationInput(billingOrdersOperationSchemas.packingAction, rawArgs);
    return operations.packingAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null] as Parameters<typeof operations.packingAction>));
  },
  tipAction: async (rawArgs) => {
    const { args } = parseOperationInput(billingOrdersOperationSchemas.tipAction, rawArgs);
    return operations.tipAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null] as Parameters<typeof operations.tipAction>));
  },
  discountAction: async (rawArgs) => {
    const { args } = parseOperationInput(billingOrdersOperationSchemas.discountAction, rawArgs);
    return operations.discountAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null] as Parameters<typeof operations.discountAction>));
  },
  billAction: async (rawArgs) => {
    const { args } = parseOperationInput(billingOrdersOperationSchemas.billAction, rawArgs);
    return operations.billAction(...([args[0] ?? null, args[1] ?? null] as Parameters<typeof operations.billAction>));
  },
  settleAction: async (rawArgs) => {
    const { args } = parseOperationInput(billingOrdersOperationSchemas.settleAction, rawArgs);
    return operations.settleAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null] as Parameters<typeof operations.settleAction>));
  },
  editBillAction: async (rawArgs) => {
    const { args } = parseOperationInput(billingOrdersOperationSchemas.editBillAction, rawArgs);
    return operations.editBillAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null] as Parameters<typeof operations.editBillAction>));
  },
  cancelAction: async (rawArgs) => {
    const { args } = parseOperationInput(billingOrdersOperationSchemas.cancelAction, rawArgs);
    return operations.cancelAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null] as Parameters<typeof operations.cancelAction>));
  },
  switchSubOutletAction: async (rawArgs) => {
    const { args } = parseOperationInput(billingOrdersOperationSchemas.switchSubOutletAction, rawArgs);
    return operations.switchSubOutletAction(...([args[0] ?? null, args[1] ?? null] as Parameters<typeof operations.switchSubOutletAction>));
  },
  setItemAvailabilityAction: async (rawArgs) => {
    const { args } = parseOperationInput(billingOrdersOperationSchemas.setItemAvailabilityAction, rawArgs);
    return operations.setItemAvailabilityAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null] as Parameters<typeof operations.setItemAvailabilityAction>));
  },
  findOrderAction: async (rawArgs) => {
    const { args } = parseOperationInput(billingOrdersOperationSchemas.findOrderAction, rawArgs);
    return operations.findOrderAction(...([args[0] ?? null, args[1] ?? null] as Parameters<typeof operations.findOrderAction>));
  },
});
