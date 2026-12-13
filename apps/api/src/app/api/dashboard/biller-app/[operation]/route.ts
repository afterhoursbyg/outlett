import { ApiProblem, operationHandler } from "@/server/http";
import * as operations from "@/server/operations/dashboard/biller-app";
import { isBillingRole } from "@outlett/auth/billing-permissions";

export const POST = operationHandler({
  saveTableAction: async (args, form) => {
    if (args.length !== 4 || typeof args[0] !== "string" || args[1] !== null && typeof args[1] !== "string" || !form) throw new ApiProblem(400, "Invalid request arguments.");
    return operations.saveTableAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null, form] as Parameters<typeof operations.saveTableAction>));
  },
  toggleTableAction: async (args) => {
    if (args.length !== 3 || typeof args[0] !== "string" || typeof args[1] !== "string" || typeof args[2] !== "boolean") throw new ApiProblem(400, "Invalid request arguments.");
    return operations.toggleTableAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null] as Parameters<typeof operations.toggleTableAction>));
  },
  deleteTableAction: async (args) => {
    if (args.length !== 2 || typeof args[0] !== "string" || typeof args[1] !== "string") throw new ApiProblem(400, "Invalid request arguments.");
    return operations.deleteTableAction(...([args[0] ?? null, args[1] ?? null] as Parameters<typeof operations.deleteTableAction>));
  },
  saveBillingPermissionsAction: async (args) => {
    const [outletSlug, userId, role, permissions] = args;
    if (args.length !== 4 || typeof outletSlug !== "string" || typeof userId !== "string" || typeof role !== "string" || !isBillingRole(role) || !Array.isArray(permissions)) throw new ApiProblem(400, "Invalid request arguments.");
    return operations.saveBillingPermissionsAction(outletSlug, userId, role, permissions);
  },
  setBillingRoleAction: async (args) => {
    const [outletSlug, userId, role, permissions] = args;
    if (args.length !== 4 || typeof outletSlug !== "string" || typeof userId !== "string" || typeof role !== "string" || !isBillingRole(role) || (permissions !== null && !Array.isArray(permissions))) throw new ApiProblem(400, "Invalid request arguments.");
    return operations.setBillingRoleAction(outletSlug, userId, role, permissions);
  },
}, true);
