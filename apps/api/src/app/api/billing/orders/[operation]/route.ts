import { ApiProblem, operationHandler } from "@/server/http";
import * as operations from "@/server/operations/billing/orders";

export const POST = operationHandler({
  sendKotAction: async (args) => {
    if (args.length !== 2 || typeof args[0] !== "string") throw new ApiProblem(400, "Invalid request arguments.");
    return operations.sendKotAction(...([args[0] ?? null, args[1] ?? null] as Parameters<typeof operations.sendKotAction>));
  },
  updateDetailsAction: async (args) => {
    if (args.length !== 3 || typeof args[0] !== "string" || typeof args[1] !== "string") throw new ApiProblem(400, "Invalid request arguments.");
    return operations.updateDetailsAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null] as Parameters<typeof operations.updateDetailsAction>));
  },
  shiftTableAction: async (args) => {
    if (args.length !== 3 || typeof args[0] !== "string" || typeof args[1] !== "string" || typeof args[2] !== "string") throw new ApiProblem(400, "Invalid request arguments.");
    return operations.shiftTableAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null] as Parameters<typeof operations.shiftTableAction>));
  },
  changeItemAction: async (args) => {
    if (args.length !== 4 || typeof args[0] !== "string" || typeof args[1] !== "string" || typeof args[2] !== "string" || typeof args[3] !== "number") throw new ApiProblem(400, "Invalid request arguments.");
    return operations.changeItemAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null, args[3] ?? null] as Parameters<typeof operations.changeItemAction>));
  },
  packingAction: async (args) => {
    if (args.length !== 3 || typeof args[0] !== "string" || typeof args[1] !== "string" || typeof args[2] !== "string") throw new ApiProblem(400, "Invalid request arguments.");
    return operations.packingAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null] as Parameters<typeof operations.packingAction>));
  },
  tipAction: async (args) => {
    if (args.length !== 3 || typeof args[0] !== "string" || typeof args[1] !== "string" || typeof args[2] !== "string") throw new ApiProblem(400, "Invalid request arguments.");
    return operations.tipAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null] as Parameters<typeof operations.tipAction>));
  },
  discountAction: async (args) => {
    if (args.length !== 3 || typeof args[0] !== "string" || typeof args[1] !== "string" || typeof args[2] !== "string") throw new ApiProblem(400, "Invalid request arguments.");
    return operations.discountAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null] as Parameters<typeof operations.discountAction>));
  },
  billAction: async (args) => {
    if (args.length !== 2 || typeof args[0] !== "string" || typeof args[1] !== "string") throw new ApiProblem(400, "Invalid request arguments.");
    return operations.billAction(...([args[0] ?? null, args[1] ?? null] as Parameters<typeof operations.billAction>));
  },
  settleAction: async (args) => {
    if (args.length !== 3 || typeof args[0] !== "string" || typeof args[1] !== "string") throw new ApiProblem(400, "Invalid request arguments.");
    return operations.settleAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null] as Parameters<typeof operations.settleAction>));
  },
  editBillAction: async (args) => {
    if (args.length !== 3 || typeof args[0] !== "string" || typeof args[1] !== "string") throw new ApiProblem(400, "Invalid request arguments.");
    return operations.editBillAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null] as Parameters<typeof operations.editBillAction>));
  },
  cancelAction: async (args) => {
    if (args.length !== 3 || typeof args[0] !== "string" || typeof args[1] !== "string" || typeof args[2] !== "string") throw new ApiProblem(400, "Invalid request arguments.");
    return operations.cancelAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null] as Parameters<typeof operations.cancelAction>));
  },
  switchSubOutletAction: async (args) => {
    if (args.length !== 2 || typeof args[0] !== "string" || typeof args[1] !== "string") throw new ApiProblem(400, "Invalid request arguments.");
    return operations.switchSubOutletAction(...([args[0] ?? null, args[1] ?? null] as Parameters<typeof operations.switchSubOutletAction>));
  },
  setItemAvailabilityAction: async (args) => {
    if (args.length !== 3 || typeof args[0] !== "string" || typeof args[1] !== "string" || typeof args[2] !== "boolean") throw new ApiProblem(400, "Invalid request arguments.");
    return operations.setItemAvailabilityAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null] as Parameters<typeof operations.setItemAvailabilityAction>));
  },
  findOrderAction: async (args) => {
    if (args.length !== 2 || typeof args[0] !== "string" || typeof args[1] !== "number") throw new ApiProblem(400, "Invalid request arguments.");
    return operations.findOrderAction(...([args[0] ?? null, args[1] ?? null] as Parameters<typeof operations.findOrderAction>));
  },
}, true);
