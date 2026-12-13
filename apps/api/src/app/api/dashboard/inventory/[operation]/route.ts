import { ApiProblem, operationHandler } from "@/server/http";
import * as operations from "@/server/operations/dashboard/inventory";

export const POST = operationHandler({
  createItemAction: async (args, form) => {
    if (args.length !== 3 || typeof args[0] !== "string" || !form) throw new ApiProblem(400, "Invalid request arguments.");
    return operations.createItemAction(...([args[0] ?? null, args[1] ?? null, form] as Parameters<typeof operations.createItemAction>));
  },
  toggleItemAction: async (args) => {
    if (args.length !== 3 || typeof args[0] !== "string" || typeof args[1] !== "string" || typeof args[2] !== "boolean") throw new ApiProblem(400, "Invalid request arguments.");
    return operations.toggleItemAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null] as Parameters<typeof operations.toggleItemAction>));
  },
  createSupplierAction: async (args, form) => {
    if (args.length !== 3 || typeof args[0] !== "string" || !form) throw new ApiProblem(400, "Invalid request arguments.");
    return operations.createSupplierAction(...([args[0] ?? null, args[1] ?? null, form] as Parameters<typeof operations.createSupplierAction>));
  },
  updateSupplierAction: async (args, form) => {
    if (args.length !== 4 || typeof args[0] !== "string" || typeof args[1] !== "string" || !form) throw new ApiProblem(400, "Invalid request arguments.");
    return operations.updateSupplierAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null, form] as Parameters<typeof operations.updateSupplierAction>));
  },
  toggleSupplierAction: async (args) => {
    if (args.length !== 3 || typeof args[0] !== "string" || typeof args[1] !== "string" || typeof args[2] !== "boolean") throw new ApiProblem(400, "Invalid request arguments.");
    return operations.toggleSupplierAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null] as Parameters<typeof operations.toggleSupplierAction>));
  },
  postPurchaseAction: async (args, form) => {
    if (args.length !== 3 || typeof args[0] !== "string" || !form) throw new ApiProblem(400, "Invalid request arguments.");
    return operations.postPurchaseAction(...([args[0] ?? null, args[1] ?? null, form] as Parameters<typeof operations.postPurchaseAction>));
  },
  editPurchaseDayAction: async (args) => {
    if (args.length !== 3 || typeof args[0] !== "string" || typeof args[1] !== "string") throw new ApiProblem(400, "Invalid request arguments.");
    return operations.editPurchaseDayAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null] as Parameters<typeof operations.editPurchaseDayAction>));
  },
  loadPurchaseDayLinesAction: async (args) => {
    if (args.length !== 2 || typeof args[0] !== "string" || typeof args[1] !== "string") throw new ApiProblem(400, "Invalid request arguments.");
    return operations.loadPurchaseDayLinesAction(...([args[0] ?? null, args[1] ?? null] as Parameters<typeof operations.loadPurchaseDayLinesAction>));
  },
  loadPurchaseDayLogsAction: async (args) => {
    if (args.length < 2 || args.length > 3 || typeof args[0] !== "string" || typeof args[1] !== "string" || typeof args[2] !== "string" && args[2] != null) throw new ApiProblem(400, "Invalid request arguments.");
    return operations.loadPurchaseDayLogsAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? undefined] as Parameters<typeof operations.loadPurchaseDayLogsAction>));
  },
  logWastageAction: async (args, form) => {
    if (args.length !== 3 || typeof args[0] !== "string" || !form) throw new ApiProblem(400, "Invalid request arguments.");
    return operations.logWastageAction(...([args[0] ?? null, args[1] ?? null, form] as Parameters<typeof operations.logWastageAction>));
  },
  decideWastageAction: async (args) => {
    if (args.length !== 3 || typeof args[0] !== "string" || typeof args[1] !== "string" || typeof args[2] !== "boolean") throw new ApiProblem(400, "Invalid request arguments.");
    return operations.decideWastageAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null] as Parameters<typeof operations.decideWastageAction>));
  },
  updateItemAction: async (args, form) => {
    if (args.length !== 4 || typeof args[0] !== "string" || typeof args[1] !== "string" || !form) throw new ApiProblem(400, "Invalid request arguments.");
    return operations.updateItemAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null, form] as Parameters<typeof operations.updateItemAction>));
  },
  deleteItemAction: async (args) => {
    if (args.length !== 2 || typeof args[0] !== "string" || typeof args[1] !== "string") throw new ApiProblem(400, "Invalid request arguments.");
    return operations.deleteItemAction(...([args[0] ?? null, args[1] ?? null] as Parameters<typeof operations.deleteItemAction>));
  },
  createCategoryAction: async (args, form) => {
    if (args.length !== 3 || typeof args[0] !== "string" || !form) throw new ApiProblem(400, "Invalid request arguments.");
    return operations.createCategoryAction(...([args[0] ?? null, args[1] ?? null, form] as Parameters<typeof operations.createCategoryAction>));
  },
  renameCategoryAction: async (args, form) => {
    if (args.length !== 4 || typeof args[0] !== "string" || typeof args[1] !== "string" || !form) throw new ApiProblem(400, "Invalid request arguments.");
    return operations.renameCategoryAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null, form] as Parameters<typeof operations.renameCategoryAction>));
  },
  deleteCategoryAction: async (args) => {
    if (args.length !== 2 || typeof args[0] !== "string" || typeof args[1] !== "string") throw new ApiProblem(400, "Invalid request arguments.");
    return operations.deleteCategoryAction(...([args[0] ?? null, args[1] ?? null] as Parameters<typeof operations.deleteCategoryAction>));
  },
  createUnitAction: async (args, form) => {
    if (args.length !== 3 || typeof args[0] !== "string" || !form) throw new ApiProblem(400, "Invalid request arguments.");
    return operations.createUnitAction(...([args[0] ?? null, args[1] ?? null, form] as Parameters<typeof operations.createUnitAction>));
  },
  updateUnitAction: async (args, form) => {
    if (args.length !== 4 || typeof args[0] !== "string" || typeof args[1] !== "string" || !form) throw new ApiProblem(400, "Invalid request arguments.");
    return operations.updateUnitAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null, form] as Parameters<typeof operations.updateUnitAction>));
  },
  deleteUnitAction: async (args) => {
    if (args.length !== 2 || typeof args[0] !== "string" || typeof args[1] !== "string") throw new ApiProblem(400, "Invalid request arguments.");
    return operations.deleteUnitAction(...([args[0] ?? null, args[1] ?? null] as Parameters<typeof operations.deleteUnitAction>));
  },
  selectSubOutletAction: async (args) => {
    if (args.length !== 2 || typeof args[0] !== "string" || typeof args[1] !== "string") throw new ApiProblem(400, "Invalid request arguments.");
    return operations.selectSubOutletAction(...([args[0] ?? null, args[1] ?? null] as Parameters<typeof operations.selectSubOutletAction>));
  },
  createSubOutletAction: async (args, form) => {
    if (args.length !== 3 || typeof args[0] !== "string" || !form) throw new ApiProblem(400, "Invalid request arguments.");
    return operations.createSubOutletAction(...([args[0] ?? null, args[1] ?? null, form] as Parameters<typeof operations.createSubOutletAction>));
  },
  renameSubOutletAction: async (args, form) => {
    if (args.length !== 4 || typeof args[0] !== "string" || typeof args[1] !== "string" || !form) throw new ApiProblem(400, "Invalid request arguments.");
    return operations.renameSubOutletAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null, form] as Parameters<typeof operations.renameSubOutletAction>));
  },
  toggleSubOutletAction: async (args) => {
    if (args.length !== 3 || typeof args[0] !== "string" || typeof args[1] !== "string" || typeof args[2] !== "boolean") throw new ApiProblem(400, "Invalid request arguments.");
    return operations.toggleSubOutletAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null] as Parameters<typeof operations.toggleSubOutletAction>));
  },
  deleteSubOutletAction: async (args) => {
    if (args.length !== 2 || typeof args[0] !== "string" || typeof args[1] !== "string") throw new ApiProblem(400, "Invalid request arguments.");
    return operations.deleteSubOutletAction(...([args[0] ?? null, args[1] ?? null] as Parameters<typeof operations.deleteSubOutletAction>));
  },
  sendTransferAction: async (args, form) => {
    if (args.length !== 3 || typeof args[0] !== "string" || !form) throw new ApiProblem(400, "Invalid request arguments.");
    return operations.sendTransferAction(...([args[0] ?? null, args[1] ?? null, form] as Parameters<typeof operations.sendTransferAction>));
  },
  sendProductTransferAction: async (args, form) => {
    if (args.length !== 3 || typeof args[0] !== "string" || !form) throw new ApiProblem(400, "Invalid request arguments.");
    return operations.sendProductTransferAction(...([args[0] ?? null, args[1] ?? null, form] as Parameters<typeof operations.sendProductTransferAction>));
  },
  acceptTransferAction: async (args) => {
    if (args.length !== 2 || typeof args[0] !== "string" || typeof args[1] !== "string") throw new ApiProblem(400, "Invalid request arguments.");
    return operations.acceptTransferAction(...([args[0] ?? null, args[1] ?? null] as Parameters<typeof operations.acceptTransferAction>));
  },
  rejectTransferAction: async (args) => {
    if (args.length !== 3 || typeof args[0] !== "string" || typeof args[1] !== "string" || typeof args[2] !== "string") throw new ApiProblem(400, "Invalid request arguments.");
    return operations.rejectTransferAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null] as Parameters<typeof operations.rejectTransferAction>));
  },
  closeDayAction: async (args) => {
    if (args.length !== 2 || typeof args[0] !== "string" || typeof args[1] !== "string") throw new ApiProblem(400, "Invalid request arguments.");
    return operations.closeDayAction(...([args[0] ?? null, args[1] ?? null] as Parameters<typeof operations.closeDayAction>));
  },
  reopenDayAction: async (args) => {
    if (args.length !== 2 || typeof args[0] !== "string" || typeof args[1] !== "string") throw new ApiProblem(400, "Invalid request arguments.");
    return operations.reopenDayAction(...([args[0] ?? null, args[1] ?? null] as Parameters<typeof operations.reopenDayAction>));
  },
  getNotificationsAction: async (args) => {
    if (args.length !== 1 || typeof args[0] !== "string") throw new ApiProblem(400, "Invalid request arguments.");
    return operations.getNotificationsAction(...([args[0] ?? null] as Parameters<typeof operations.getNotificationsAction>));
  },
  setProductStockAction: async (args) => {
    if (args.length !== 3 || typeof args[0] !== "string" || typeof args[1] !== "string" || typeof args[2] !== "boolean") throw new ApiProblem(400, "Invalid request arguments.");
    return operations.setProductStockAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null] as Parameters<typeof operations.setProductStockAction>));
  },
  loadRecordLogsAction: async (args) => {
    if (args.length !== 3 || typeof args[0] !== "string" || typeof args[2] !== "string") throw new ApiProblem(400, "Invalid request arguments.");
    return operations.loadRecordLogsAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null] as Parameters<typeof operations.loadRecordLogsAction>));
  },
  respondToIssueAction: async (args) => {
    if (args.length < 3 || args.length > 4 || typeof args[0] !== "string" || typeof args[1] !== "string" || typeof args[3] !== "string" && args[3] != null) throw new ApiProblem(400, "Invalid request arguments.");
    return operations.respondToIssueAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null, args[3] ?? undefined] as Parameters<typeof operations.respondToIssueAction>));
  },
  confirmReturnAction: async (args) => {
    if (args.length < 3 || args.length > 4 || typeof args[0] !== "string" || typeof args[1] !== "string" || typeof args[2] !== "boolean" || typeof args[3] !== "string" && args[3] != null) throw new ApiProblem(400, "Invalid request arguments.");
    return operations.confirmReturnAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null, args[3] ?? undefined] as Parameters<typeof operations.confirmReturnAction>));
  },
}, true);
