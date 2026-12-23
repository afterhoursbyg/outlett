import { z } from "zod";
import { multipartOperationInput, operationInput } from "../../../server/operation-schema";

export const menuOperationSchemas = {
  setDineInQrAction: operationInput(z.tuple([z.string(), z.boolean()], z.unknown())),
  changeMenuTaxAction: operationInput(z.tuple([z.string(), z.unknown()])),
  createMenuTaxAction: operationInput(z.tuple([z.string(), z.unknown()])),
  createMenuItemAction: multipartOperationInput(z.tuple([z.string(), z.unknown(), z.unknown()])),
  updateMenuItemAction: multipartOperationInput(z.tuple([z.string(), z.string(), z.unknown(), z.unknown()])),
  changeMenuVariantAction: operationInput(z.tuple([z.string(), z.unknown()])),
  toggleMenuItemAction: operationInput(z.tuple([z.string(), z.string(), z.boolean()])),
  deleteMenuItemAction: operationInput(z.tuple([z.string(), z.string()])),
  saveRecipeAction: operationInput(z.tuple([z.string(), z.string(), z.array(z.unknown())])),
  createMenuCategoryAction: multipartOperationInput(z.tuple([z.string(), z.unknown(), z.unknown()])),
  renameMenuCategoryAction: multipartOperationInput(z.tuple([z.string(), z.string(), z.unknown(), z.unknown()])),
  deleteMenuCategoryAction: operationInput(z.tuple([z.string(), z.string()])),
  reorderMenuAction: operationInput(z.tuple([z.string(), z.unknown(), z.array(z.unknown())])),
};
