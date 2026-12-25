import { postOperation } from "@outlett/api-client";
import type * as Operations from "@outlett/types/dashboard/inventory";


export const createItemAction = (...args: Parameters<typeof Operations.createItemAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.createItemAction>>>("/api/dashboard/inventory/createItemAction", args);

export const toggleItemAction = (...args: Parameters<typeof Operations.toggleItemAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.toggleItemAction>>>("/api/dashboard/inventory/toggleItemAction", args);

export const createSupplierAction = (...args: Parameters<typeof Operations.createSupplierAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.createSupplierAction>>>("/api/dashboard/inventory/createSupplierAction", args);

export const updateSupplierAction = (...args: Parameters<typeof Operations.updateSupplierAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.updateSupplierAction>>>("/api/dashboard/inventory/updateSupplierAction", args);

export const toggleSupplierAction = (...args: Parameters<typeof Operations.toggleSupplierAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.toggleSupplierAction>>>("/api/dashboard/inventory/toggleSupplierAction", args);

export const postPurchaseAction = (...args: Parameters<typeof Operations.postPurchaseAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.postPurchaseAction>>>("/api/dashboard/inventory/postPurchaseAction", args);

export const editPurchaseDayAction = (...args: Parameters<typeof Operations.editPurchaseDayAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.editPurchaseDayAction>>>("/api/dashboard/inventory/editPurchaseDayAction", args);

export const loadPurchaseDayLinesAction = (...args: Parameters<typeof Operations.loadPurchaseDayLinesAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.loadPurchaseDayLinesAction>>>("/api/dashboard/inventory/loadPurchaseDayLinesAction", args);

export const loadPurchaseDayLogsAction = (...args: Parameters<typeof Operations.loadPurchaseDayLogsAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.loadPurchaseDayLogsAction>>>("/api/dashboard/inventory/loadPurchaseDayLogsAction", args);

export const logWastageAction = (...args: Parameters<typeof Operations.logWastageAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.logWastageAction>>>("/api/dashboard/inventory/logWastageAction", args);

export const decideWastageAction = (...args: Parameters<typeof Operations.decideWastageAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.decideWastageAction>>>("/api/dashboard/inventory/decideWastageAction", args);

export const updateItemAction = (...args: Parameters<typeof Operations.updateItemAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.updateItemAction>>>("/api/dashboard/inventory/updateItemAction", args);

export const deleteItemAction = (...args: Parameters<typeof Operations.deleteItemAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.deleteItemAction>>>("/api/dashboard/inventory/deleteItemAction", args);

export const createCategoryAction = (...args: Parameters<typeof Operations.createCategoryAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.createCategoryAction>>>("/api/dashboard/inventory/createCategoryAction", args);

export const renameCategoryAction = (...args: Parameters<typeof Operations.renameCategoryAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.renameCategoryAction>>>("/api/dashboard/inventory/renameCategoryAction", args);

export const deleteCategoryAction = (...args: Parameters<typeof Operations.deleteCategoryAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.deleteCategoryAction>>>("/api/dashboard/inventory/deleteCategoryAction", args);

export const createUnitAction = (...args: Parameters<typeof Operations.createUnitAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.createUnitAction>>>("/api/dashboard/inventory/createUnitAction", args);

export const updateUnitAction = (...args: Parameters<typeof Operations.updateUnitAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.updateUnitAction>>>("/api/dashboard/inventory/updateUnitAction", args);

export const deleteUnitAction = (...args: Parameters<typeof Operations.deleteUnitAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.deleteUnitAction>>>("/api/dashboard/inventory/deleteUnitAction", args);

export const selectSubOutletAction = (...args: Parameters<typeof Operations.selectSubOutletAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.selectSubOutletAction>>>("/api/dashboard/inventory/selectSubOutletAction", args);

export const createSubOutletAction = (...args: Parameters<typeof Operations.createSubOutletAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.createSubOutletAction>>>("/api/dashboard/inventory/createSubOutletAction", args);

export const renameSubOutletAction = (...args: Parameters<typeof Operations.renameSubOutletAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.renameSubOutletAction>>>("/api/dashboard/inventory/renameSubOutletAction", args);

export const toggleSubOutletAction = (...args: Parameters<typeof Operations.toggleSubOutletAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.toggleSubOutletAction>>>("/api/dashboard/inventory/toggleSubOutletAction", args);

export const deleteSubOutletAction = (...args: Parameters<typeof Operations.deleteSubOutletAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.deleteSubOutletAction>>>("/api/dashboard/inventory/deleteSubOutletAction", args);

export const sendTransferAction = (...args: Parameters<typeof Operations.sendTransferAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.sendTransferAction>>>("/api/dashboard/inventory/sendTransferAction", args);

export const sendProductTransferAction = (...args: Parameters<typeof Operations.sendProductTransferAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.sendProductTransferAction>>>("/api/dashboard/inventory/sendProductTransferAction", args);

export const acceptTransferAction = (...args: Parameters<typeof Operations.acceptTransferAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.acceptTransferAction>>>("/api/dashboard/inventory/acceptTransferAction", args);

export const rejectTransferAction = (...args: Parameters<typeof Operations.rejectTransferAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.rejectTransferAction>>>("/api/dashboard/inventory/rejectTransferAction", args);

export const closeDayAction = (...args: Parameters<typeof Operations.closeDayAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.closeDayAction>>>("/api/dashboard/inventory/closeDayAction", args);

export const reopenDayAction = (...args: Parameters<typeof Operations.reopenDayAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.reopenDayAction>>>("/api/dashboard/inventory/reopenDayAction", args);

export const setStockQuantityAction = (...args: Parameters<typeof Operations.setStockQuantityAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.setStockQuantityAction>>>("/api/dashboard/inventory/setStockQuantityAction", args);

export const setPickupAction = (...args: Parameters<typeof Operations.setPickupAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.setPickupAction>>>("/api/dashboard/inventory/setPickupAction", args);

export const setDeliveryAction = (...args: Parameters<typeof Operations.setDeliveryAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.setDeliveryAction>>>("/api/dashboard/inventory/setDeliveryAction", args);

export const setLiveViewAction = (...args: Parameters<typeof Operations.setLiveViewAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.setLiveViewAction>>>("/api/dashboard/inventory/setLiveViewAction", args);

export const setDineInAction = (...args: Parameters<typeof Operations.setDineInAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.setDineInAction>>>("/api/dashboard/inventory/setDineInAction", args);

export const setProductStockAction = (...args: Parameters<typeof Operations.setProductStockAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.setProductStockAction>>>("/api/dashboard/inventory/setProductStockAction", args);

export const respondToIssueAction = (...args: Parameters<typeof Operations.respondToIssueAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.respondToIssueAction>>>("/api/dashboard/inventory/respondToIssueAction", args);

export const confirmReturnAction = (...args: Parameters<typeof Operations.confirmReturnAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.confirmReturnAction>>>("/api/dashboard/inventory/confirmReturnAction", args);
