import { z } from "zod";
import { operationInput } from "../../../server/operation-schema";

export const billingOrdersOperationSchemas = {
  billItemsAction: operationInput(z.tuple([z.string(), z.unknown()])),
  sendKotAction: operationInput(z.tuple([z.string(), z.unknown()])),
  updateDetailsAction: operationInput(z.tuple([z.string(), z.string(), z.unknown()])),
  shiftTableAction: operationInput(z.tuple([z.string(), z.string(), z.string()])),
  changeItemAction: operationInput(z.tuple([z.string(), z.string(), z.string(), z.number()])),
  packingAction: operationInput(z.tuple([z.string(), z.string(), z.string()])),
  tipAction: operationInput(z.tuple([z.string(), z.string(), z.string()])),
  discountAction: operationInput(z.tuple([z.string(), z.string(), z.string()])),
  billAction: operationInput(z.tuple([z.string(), z.string()])),
  settleAction: operationInput(z.tuple([z.string(), z.string(), z.unknown()])),
  editBillAction: operationInput(z.tuple([z.string(), z.string(), z.unknown()])),
  cancelAction: operationInput(z.tuple([z.string(), z.string(), z.string()])),
  switchSubOutletAction: operationInput(z.tuple([z.string(), z.string()])),
  setItemAvailabilityAction: operationInput(z.tuple([z.string(), z.string(), z.boolean()])),
  findOrderAction: operationInput(z.tuple([z.string(), z.number()])),
};
