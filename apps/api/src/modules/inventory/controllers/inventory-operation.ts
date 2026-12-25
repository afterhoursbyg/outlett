import { parseOperationInput } from "../../../server/operation-schema";
import { inventoryOperationSchemas } from "../schemas/inventory-operation";
import { operationHandler } from "../../../server/http";
import * as operations from "../operations";
import * as subOutletOperations from "../../outlets/operations/sub-outlets";
import { getNotificationsAction } from "../../outlets/operations/notifications";

export const POST = operationHandler({
  createItemAction: async (rawArgs, rawForm) => {
    const { args, form } = parseOperationInput(inventoryOperationSchemas.createItemAction, rawArgs, rawForm);
    return operations.createItemAction(...([args[0] ?? null, args[1] ?? null, form] as Parameters<typeof operations.createItemAction>));
  },
  toggleItemAction: async (rawArgs) => {
    const { args } = parseOperationInput(inventoryOperationSchemas.toggleItemAction, rawArgs);
    return operations.toggleItemAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null] as Parameters<typeof operations.toggleItemAction>));
  },
  createSupplierAction: async (rawArgs, rawForm) => {
    const { args, form } = parseOperationInput(inventoryOperationSchemas.createSupplierAction, rawArgs, rawForm);
    return operations.createSupplierAction(...([args[0] ?? null, args[1] ?? null, form] as Parameters<typeof operations.createSupplierAction>));
  },
  updateSupplierAction: async (rawArgs, rawForm) => {
    const { args, form } = parseOperationInput(inventoryOperationSchemas.updateSupplierAction, rawArgs, rawForm);
    return operations.updateSupplierAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null, form] as Parameters<typeof operations.updateSupplierAction>));
  },
  toggleSupplierAction: async (rawArgs) => {
    const { args } = parseOperationInput(inventoryOperationSchemas.toggleSupplierAction, rawArgs);
    return operations.toggleSupplierAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null] as Parameters<typeof operations.toggleSupplierAction>));
  },
  postPurchaseAction: async (rawArgs, rawForm) => {
    const { args, form } = parseOperationInput(inventoryOperationSchemas.postPurchaseAction, rawArgs, rawForm);
    return operations.postPurchaseAction(...([args[0] ?? null, args[1] ?? null, form] as Parameters<typeof operations.postPurchaseAction>));
  },
  editPurchaseDayAction: async (rawArgs) => {
    const { args } = parseOperationInput(inventoryOperationSchemas.editPurchaseDayAction, rawArgs);
    return operations.editPurchaseDayAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null] as Parameters<typeof operations.editPurchaseDayAction>));
  },
  loadPurchaseDayLinesAction: async (rawArgs) => {
    const { args } = parseOperationInput(inventoryOperationSchemas.loadPurchaseDayLinesAction, rawArgs);
    return operations.loadPurchaseDayLinesAction(...([args[0] ?? null, args[1] ?? null] as Parameters<typeof operations.loadPurchaseDayLinesAction>));
  },
  loadPurchaseDayLogsAction: async (rawArgs) => {
    const { args } = parseOperationInput(inventoryOperationSchemas.loadPurchaseDayLogsAction, rawArgs);
    return operations.loadPurchaseDayLogsAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? undefined] as Parameters<typeof operations.loadPurchaseDayLogsAction>));
  },
  logWastageAction: async (rawArgs, rawForm) => {
    const { args, form } = parseOperationInput(inventoryOperationSchemas.logWastageAction, rawArgs, rawForm);
    return operations.logWastageAction(...([args[0] ?? null, args[1] ?? null, form] as Parameters<typeof operations.logWastageAction>));
  },
  decideWastageAction: async (rawArgs) => {
    const { args } = parseOperationInput(inventoryOperationSchemas.decideWastageAction, rawArgs);
    return operations.decideWastageAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null] as Parameters<typeof operations.decideWastageAction>));
  },
  updateItemAction: async (rawArgs, rawForm) => {
    const { args, form } = parseOperationInput(inventoryOperationSchemas.updateItemAction, rawArgs, rawForm);
    return operations.updateItemAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null, form] as Parameters<typeof operations.updateItemAction>));
  },
  deleteItemAction: async (rawArgs) => {
    const { args } = parseOperationInput(inventoryOperationSchemas.deleteItemAction, rawArgs);
    return operations.deleteItemAction(...([args[0] ?? null, args[1] ?? null] as Parameters<typeof operations.deleteItemAction>));
  },
  createCategoryAction: async (rawArgs, rawForm) => {
    const { args, form } = parseOperationInput(inventoryOperationSchemas.createCategoryAction, rawArgs, rawForm);
    return operations.createCategoryAction(...([args[0] ?? null, args[1] ?? null, form] as Parameters<typeof operations.createCategoryAction>));
  },
  renameCategoryAction: async (rawArgs, rawForm) => {
    const { args, form } = parseOperationInput(inventoryOperationSchemas.renameCategoryAction, rawArgs, rawForm);
    return operations.renameCategoryAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null, form] as Parameters<typeof operations.renameCategoryAction>));
  },
  deleteCategoryAction: async (rawArgs) => {
    const { args } = parseOperationInput(inventoryOperationSchemas.deleteCategoryAction, rawArgs);
    return operations.deleteCategoryAction(...([args[0] ?? null, args[1] ?? null] as Parameters<typeof operations.deleteCategoryAction>));
  },
  createUnitAction: async (rawArgs, rawForm) => {
    const { args, form } = parseOperationInput(inventoryOperationSchemas.createUnitAction, rawArgs, rawForm);
    return operations.createUnitAction(...([args[0] ?? null, args[1] ?? null, form] as Parameters<typeof operations.createUnitAction>));
  },
  updateUnitAction: async (rawArgs, rawForm) => {
    const { args, form } = parseOperationInput(inventoryOperationSchemas.updateUnitAction, rawArgs, rawForm);
    return operations.updateUnitAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null, form] as Parameters<typeof operations.updateUnitAction>));
  },
  deleteUnitAction: async (rawArgs) => {
    const { args } = parseOperationInput(inventoryOperationSchemas.deleteUnitAction, rawArgs);
    return operations.deleteUnitAction(...([args[0] ?? null, args[1] ?? null] as Parameters<typeof operations.deleteUnitAction>));
  },
  selectSubOutletAction: async (rawArgs) => {
    const { args } = parseOperationInput(inventoryOperationSchemas.selectSubOutletAction, rawArgs);
    return subOutletOperations.selectSubOutletAction(...([args[0] ?? null, args[1] ?? null] as Parameters<typeof subOutletOperations.selectSubOutletAction>));
  },
  createSubOutletAction: async (rawArgs, rawForm) => {
    const { args, form } = parseOperationInput(inventoryOperationSchemas.createSubOutletAction, rawArgs, rawForm);
    return subOutletOperations.createSubOutletAction(...([args[0] ?? null, args[1] ?? null, form] as Parameters<typeof subOutletOperations.createSubOutletAction>));
  },
  renameSubOutletAction: async (rawArgs, rawForm) => {
    const { args, form } = parseOperationInput(inventoryOperationSchemas.renameSubOutletAction, rawArgs, rawForm);
    return subOutletOperations.renameSubOutletAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null, form] as Parameters<typeof subOutletOperations.renameSubOutletAction>));
  },
  toggleSubOutletAction: async (rawArgs) => {
    const { args } = parseOperationInput(inventoryOperationSchemas.toggleSubOutletAction, rawArgs);
    return subOutletOperations.toggleSubOutletAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null] as Parameters<typeof subOutletOperations.toggleSubOutletAction>));
  },
  deleteSubOutletAction: async (rawArgs) => {
    const { args } = parseOperationInput(inventoryOperationSchemas.deleteSubOutletAction, rawArgs);
    return subOutletOperations.deleteSubOutletAction(...([args[0] ?? null, args[1] ?? null] as Parameters<typeof subOutletOperations.deleteSubOutletAction>));
  },
  sendTransferAction: async (rawArgs, rawForm) => {
    const { args, form } = parseOperationInput(inventoryOperationSchemas.sendTransferAction, rawArgs, rawForm);
    return operations.sendTransferAction(...([args[0] ?? null, args[1] ?? null, form] as Parameters<typeof operations.sendTransferAction>));
  },
  sendProductTransferAction: async (rawArgs, rawForm) => {
    const { args, form } = parseOperationInput(inventoryOperationSchemas.sendProductTransferAction, rawArgs, rawForm);
    return operations.sendProductTransferAction(...([args[0] ?? null, args[1] ?? null, form] as Parameters<typeof operations.sendProductTransferAction>));
  },
  acceptTransferAction: async (rawArgs) => {
    const { args } = parseOperationInput(inventoryOperationSchemas.acceptTransferAction, rawArgs);
    return operations.acceptTransferAction(...([args[0] ?? null, args[1] ?? null] as Parameters<typeof operations.acceptTransferAction>));
  },
  rejectTransferAction: async (rawArgs) => {
    const { args } = parseOperationInput(inventoryOperationSchemas.rejectTransferAction, rawArgs);
    return operations.rejectTransferAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null] as Parameters<typeof operations.rejectTransferAction>));
  },
  closeDayAction: async (rawArgs) => {
    const { args } = parseOperationInput(inventoryOperationSchemas.closeDayAction, rawArgs);
    return operations.closeDayAction(...([args[0] ?? null, args[1] ?? null] as Parameters<typeof operations.closeDayAction>));
  },
  reopenDayAction: async (rawArgs) => {
    const { args } = parseOperationInput(inventoryOperationSchemas.reopenDayAction, rawArgs);
    return operations.reopenDayAction(...([args[0] ?? null, args[1] ?? null] as Parameters<typeof operations.reopenDayAction>));
  },
  getNotificationsAction: async (rawArgs) => {
    const { args } = parseOperationInput(inventoryOperationSchemas.getNotificationsAction, rawArgs);
    return getNotificationsAction(...([args[0] ?? null] as Parameters<typeof getNotificationsAction>));
  },
  setStockQuantityAction: async (rawArgs) => {
    const { args } = parseOperationInput(inventoryOperationSchemas.setStockQuantityAction, rawArgs);
    return operations.setStockQuantityAction(args[0], args[1]);
  },
  setPickupAction: async (rawArgs) => {
    const { args } = parseOperationInput(inventoryOperationSchemas.setPickupAction, rawArgs);
    return subOutletOperations.setPickupAction(...args);
  },
  setDeliveryAction: async (rawArgs) => {
    const { args } = parseOperationInput(inventoryOperationSchemas.setDeliveryAction, rawArgs);
    return subOutletOperations.setDeliveryAction(...args);
  },
  setLiveViewAction: async (rawArgs) => {
    const { args } = parseOperationInput(inventoryOperationSchemas.setLiveViewAction, rawArgs);
    return subOutletOperations.setLiveViewAction(...args);
  },
  setDineInAction: async (rawArgs) => {
    const { args: [outletSlug, subOutletId, enabled] } = parseOperationInput(inventoryOperationSchemas.setDineInAction, rawArgs);
    return subOutletOperations.setDineInAction(outletSlug, subOutletId, enabled);
  },
  setProductStockAction: async (rawArgs) => {
    const { args } = parseOperationInput(inventoryOperationSchemas.setProductStockAction, rawArgs);
    return subOutletOperations.setProductStockAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null] as Parameters<typeof subOutletOperations.setProductStockAction>));
  },
  loadRecordLogsAction: async (rawArgs) => {
    const { args } = parseOperationInput(inventoryOperationSchemas.loadRecordLogsAction, rawArgs);
    return operations.loadRecordLogsAction(...args);
  },
  respondToIssueAction: async (rawArgs) => {
    const { args } = parseOperationInput(inventoryOperationSchemas.respondToIssueAction, rawArgs);
    return operations.respondToIssueAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null, args[3] ?? undefined] as Parameters<typeof operations.respondToIssueAction>));
  },
  confirmReturnAction: async (rawArgs) => {
    const { args } = parseOperationInput(inventoryOperationSchemas.confirmReturnAction, rawArgs);
    return operations.confirmReturnAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null, args[3] ?? undefined] as Parameters<typeof operations.confirmReturnAction>));
  },
});
