import { ApiProblem, operationHandler } from "@/server/http";
import * as operations from "@/server/operations/dashboard/menu";

export const POST = operationHandler({
  setDineInQrAction: async ([slug, enabled]) => {
    if (typeof slug !== "string" || typeof enabled !== "boolean") throw new ApiProblem(400, "Invalid request arguments.");
    return operations.setDineInQrAction(slug, enabled);
  },
  createMenuItemAction: async (args, form) => {
    if (args.length !== 3 || typeof args[0] !== "string" || !form) throw new ApiProblem(400, "Invalid request arguments.");
    return operations.createMenuItemAction(...([args[0] ?? null, args[1] ?? null, form] as Parameters<typeof operations.createMenuItemAction>));
  },
  updateMenuItemAction: async (args, form) => {
    if (args.length !== 4 || typeof args[0] !== "string" || typeof args[1] !== "string" || !form) throw new ApiProblem(400, "Invalid request arguments.");
    return operations.updateMenuItemAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null, form] as Parameters<typeof operations.updateMenuItemAction>));
  },
  toggleMenuItemAction: async (args) => {
    if (args.length !== 3 || typeof args[0] !== "string" || typeof args[1] !== "string" || typeof args[2] !== "boolean") throw new ApiProblem(400, "Invalid request arguments.");
    return operations.toggleMenuItemAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null] as Parameters<typeof operations.toggleMenuItemAction>));
  },
  deleteMenuItemAction: async (args) => {
    if (args.length !== 2 || typeof args[0] !== "string" || typeof args[1] !== "string") throw new ApiProblem(400, "Invalid request arguments.");
    return operations.deleteMenuItemAction(...([args[0] ?? null, args[1] ?? null] as Parameters<typeof operations.deleteMenuItemAction>));
  },
  saveRecipeAction: async (args) => {
    if (args.length !== 3 || typeof args[0] !== "string" || typeof args[1] !== "string" || !Array.isArray(args[2])) throw new ApiProblem(400, "Invalid request arguments.");
    return operations.saveRecipeAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null] as Parameters<typeof operations.saveRecipeAction>));
  },
  createMenuCategoryAction: async (args, form) => {
    if (args.length !== 3 || typeof args[0] !== "string" || !form) throw new ApiProblem(400, "Invalid request arguments.");
    return operations.createMenuCategoryAction(...([args[0] ?? null, args[1] ?? null, form] as Parameters<typeof operations.createMenuCategoryAction>));
  },
  renameMenuCategoryAction: async (args, form) => {
    if (args.length !== 4 || typeof args[0] !== "string" || typeof args[1] !== "string" || !form) throw new ApiProblem(400, "Invalid request arguments.");
    return operations.renameMenuCategoryAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null, form] as Parameters<typeof operations.renameMenuCategoryAction>));
  },
  deleteMenuCategoryAction: async (args) => {
    if (args.length !== 2 || typeof args[0] !== "string" || typeof args[1] !== "string") throw new ApiProblem(400, "Invalid request arguments.");
    return operations.deleteMenuCategoryAction(...([args[0] ?? null, args[1] ?? null] as Parameters<typeof operations.deleteMenuCategoryAction>));
  },
  reorderMenuAction: async (args) => {
    if (args.length !== 3 || typeof args[0] !== "string" || !Array.isArray(args[2])) throw new ApiProblem(400, "Invalid request arguments.");
    return operations.reorderMenuAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null] as Parameters<typeof operations.reorderMenuAction>));
  },
}, true);
