import { parseOperationInput } from "../../../server/operation-schema";
import { menuOperationSchemas } from "../schemas/menu-operation";
import { operationHandler } from "../../../server/http";
import * as operations from "../operations/menu";

export const POST = operationHandler({
  setDineInQrAction: async (rawArgs) => {
    const { args } = parseOperationInput(menuOperationSchemas.setDineInQrAction, rawArgs);
    const [slug, enabled] = args;
    return operations.setDineInQrAction(slug, enabled);
  },
  changeMenuTaxAction: async (rawArgs) => {
    const { args: [slug, change] } = parseOperationInput(menuOperationSchemas.changeMenuTaxAction, rawArgs);
    return operations.changeMenuTaxAction(slug, change);
  },
  createMenuTaxAction: async (rawArgs) => {
    const { args: [slug, tax] } = parseOperationInput(menuOperationSchemas.createMenuTaxAction, rawArgs);
    return operations.createMenuTaxAction(slug, tax);
  },
  createMenuItemAction: async (rawArgs, rawForm) => {
    const { args, form } = parseOperationInput(menuOperationSchemas.createMenuItemAction, rawArgs, rawForm);
    return operations.createMenuItemAction(...([args[0] ?? null, args[1] ?? null, form] as Parameters<typeof operations.createMenuItemAction>));
  },
  updateMenuItemAction: async (rawArgs, rawForm) => {
    const { args, form } = parseOperationInput(menuOperationSchemas.updateMenuItemAction, rawArgs, rawForm);
    return operations.updateMenuItemAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null, form] as Parameters<typeof operations.updateMenuItemAction>));
  },
  changeMenuVariantAction: async (rawArgs) => {
    const { args: [slug, change] } = parseOperationInput(menuOperationSchemas.changeMenuVariantAction, rawArgs);
    return operations.changeMenuVariantAction(slug, change);
  },
  toggleMenuItemAction: async (rawArgs) => {
    const { args } = parseOperationInput(menuOperationSchemas.toggleMenuItemAction, rawArgs);
    return operations.toggleMenuItemAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null] as Parameters<typeof operations.toggleMenuItemAction>));
  },
  deleteMenuItemAction: async (rawArgs) => {
    const { args } = parseOperationInput(menuOperationSchemas.deleteMenuItemAction, rawArgs);
    return operations.deleteMenuItemAction(...([args[0] ?? null, args[1] ?? null] as Parameters<typeof operations.deleteMenuItemAction>));
  },
  saveRecipeAction: async (rawArgs) => {
    const { args } = parseOperationInput(menuOperationSchemas.saveRecipeAction, rawArgs);
    return operations.saveRecipeAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null] as Parameters<typeof operations.saveRecipeAction>));
  },
  createMenuCategoryAction: async (rawArgs, rawForm) => {
    const { args, form } = parseOperationInput(menuOperationSchemas.createMenuCategoryAction, rawArgs, rawForm);
    return operations.createMenuCategoryAction(...([args[0] ?? null, args[1] ?? null, form] as Parameters<typeof operations.createMenuCategoryAction>));
  },
  renameMenuCategoryAction: async (rawArgs, rawForm) => {
    const { args, form } = parseOperationInput(menuOperationSchemas.renameMenuCategoryAction, rawArgs, rawForm);
    return operations.renameMenuCategoryAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null, form] as Parameters<typeof operations.renameMenuCategoryAction>));
  },
  deleteMenuCategoryAction: async (rawArgs) => {
    const { args } = parseOperationInput(menuOperationSchemas.deleteMenuCategoryAction, rawArgs);
    return operations.deleteMenuCategoryAction(...([args[0] ?? null, args[1] ?? null] as Parameters<typeof operations.deleteMenuCategoryAction>));
  },
  reorderMenuAction: async (rawArgs) => {
    const { args } = parseOperationInput(menuOperationSchemas.reorderMenuAction, rawArgs);
    return operations.reorderMenuAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null] as Parameters<typeof operations.reorderMenuAction>));
  },
});
