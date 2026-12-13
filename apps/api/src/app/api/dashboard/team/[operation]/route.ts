import { ApiProblem, operationHandler } from "@/server/http";
import * as operations from "@/server/operations/dashboard/team";

export const POST = operationHandler({
  createStaffUser: async (args, form) => {
    if (args.length !== 3 || typeof args[0] !== "string" || !form) throw new ApiProblem(400, "Invalid request arguments.");
    return operations.createStaffUser(...([args[0] ?? null, args[1] ?? null, form] as Parameters<typeof operations.createStaffUser>));
  },
  unlockStaffUser: async (args) => {
    if (args.length !== 2 || typeof args[0] !== "string" || typeof args[1] !== "string") throw new ApiProblem(400, "Invalid request arguments.");
    return operations.unlockStaffUser(...([args[0] ?? null, args[1] ?? null] as Parameters<typeof operations.unlockStaffUser>));
  },
  resetStaffPin: async (args, form) => {
    if (args.length !== 4 || typeof args[0] !== "string" || typeof args[1] !== "string" || !form) throw new ApiProblem(400, "Invalid request arguments.");
    return operations.resetStaffPin(...([args[0] ?? null, args[1] ?? null, args[2] ?? null, form] as Parameters<typeof operations.resetStaffPin>));
  },
  updateStaffMember: async (args, form) => {
    if (args.length !== 4 || typeof args[0] !== "string" || typeof args[1] !== "string" || !form) throw new ApiProblem(400, "Invalid request arguments.");
    return operations.updateStaffMember(...([args[0] ?? null, args[1] ?? null, args[2] ?? null, form] as Parameters<typeof operations.updateStaffMember>));
  },
}, true);
