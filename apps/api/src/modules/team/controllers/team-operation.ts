import { parseOperationInput } from "../../../server/operation-schema";
import { teamOperationSchemas } from "../schemas/team-operation";
import { operationHandler } from "../../../server/http";
import * as operations from "../operations/team";

export const POST = operationHandler({
  createStaffUser: async (rawArgs, rawForm) => {
    const { args, form } = parseOperationInput(teamOperationSchemas.createStaffUser, rawArgs, rawForm);
    return operations.createStaffUser(...([args[0] ?? null, args[1] ?? null, form] as Parameters<typeof operations.createStaffUser>));
  },
  unlockStaffUser: async (rawArgs) => {
    const { args } = parseOperationInput(teamOperationSchemas.unlockStaffUser, rawArgs);
    return operations.unlockStaffUser(...([args[0] ?? null, args[1] ?? null] as Parameters<typeof operations.unlockStaffUser>));
  },
  resetStaffPin: async (rawArgs, rawForm) => {
    const { args, form } = parseOperationInput(teamOperationSchemas.resetStaffPin, rawArgs, rawForm);
    return operations.resetStaffPin(...([args[0] ?? null, args[1] ?? null, args[2] ?? null, form] as Parameters<typeof operations.resetStaffPin>));
  },
  removeStaffMember: async (rawArgs) => {
    const { args } = parseOperationInput(teamOperationSchemas.removeStaffMember, rawArgs);
    const [outletSlug, userId] = args;
    return operations.removeStaffMember(outletSlug, userId);
  },
  updateStaffMember: async (rawArgs, rawForm) => {
    const { args, form } = parseOperationInput(teamOperationSchemas.updateStaffMember, rawArgs, rawForm);
    return operations.updateStaffMember(...([args[0] ?? null, args[1] ?? null, args[2] ?? null, form] as Parameters<typeof operations.updateStaffMember>));
  },
});
