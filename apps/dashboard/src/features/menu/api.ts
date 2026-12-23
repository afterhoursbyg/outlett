import type { MenuTaxChange, MenuVariantChange } from "@outlett/validators/inventory";
import { postOperation } from "@outlett/api-client";
import type * as Operations from "@outlett/types/dashboard/menu";


export const createMenuItemAction = (...args: Parameters<typeof Operations.createMenuItemAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.createMenuItemAction>>>("/api/dashboard/menu/createMenuItemAction", args);

export const updateMenuItemAction = (...args: Parameters<typeof Operations.updateMenuItemAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.updateMenuItemAction>>>("/api/dashboard/menu/updateMenuItemAction", args);

export const changeMenuVariantAction = (outletSlug: string, change: MenuVariantChange) =>
  postOperation<Awaited<ReturnType<typeof Operations.changeMenuVariantAction>>>("/api/dashboard/menu/changeMenuVariantAction", [outletSlug, change]);

export const toggleMenuItemAction = (...args: Parameters<typeof Operations.toggleMenuItemAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.toggleMenuItemAction>>>("/api/dashboard/menu/toggleMenuItemAction", args);

export const deleteMenuItemAction = (...args: Parameters<typeof Operations.deleteMenuItemAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.deleteMenuItemAction>>>("/api/dashboard/menu/deleteMenuItemAction", args);

export const saveRecipeAction = (...args: Parameters<typeof Operations.saveRecipeAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.saveRecipeAction>>>("/api/dashboard/menu/saveRecipeAction", args);

export const createMenuCategoryAction = (...args: Parameters<typeof Operations.createMenuCategoryAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.createMenuCategoryAction>>>("/api/dashboard/menu/createMenuCategoryAction", args);

export const renameMenuCategoryAction = (...args: Parameters<typeof Operations.renameMenuCategoryAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.renameMenuCategoryAction>>>("/api/dashboard/menu/renameMenuCategoryAction", args);

export const deleteMenuCategoryAction = (...args: Parameters<typeof Operations.deleteMenuCategoryAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.deleteMenuCategoryAction>>>("/api/dashboard/menu/deleteMenuCategoryAction", args);

export const reorderMenuAction = (...args: Parameters<typeof Operations.reorderMenuAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.reorderMenuAction>>>("/api/dashboard/menu/reorderMenuAction", args);

export const setDineInQrAction = (...args: Parameters<typeof Operations.setDineInQrAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.setDineInQrAction>>>("/api/dashboard/menu/setDineInQrAction", args);


export const createMenuTaxAction = (...args: Parameters<typeof Operations.createMenuTaxAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.createMenuTaxAction>>>("/api/dashboard/menu/createMenuTaxAction", args);

export const changeMenuTaxAction = (outletSlug: string, change: MenuTaxChange) =>
  postOperation<Awaited<ReturnType<typeof Operations.changeMenuTaxAction>>>("/api/dashboard/menu/changeMenuTaxAction", [outletSlug, change]);
