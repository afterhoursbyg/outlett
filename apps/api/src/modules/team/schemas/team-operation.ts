import { z } from "zod";
import { multipartOperationInput, operationInput } from "../../../server/operation-schema";

export const teamOperationSchemas = {
  createStaffUser: multipartOperationInput(z.tuple([z.string(), z.unknown(), z.unknown()])),
  unlockStaffUser: operationInput(z.tuple([z.string(), z.string()])),
  resetStaffPin: multipartOperationInput(z.tuple([z.string(), z.string(), z.unknown(), z.unknown()])),
  removeStaffMember: operationInput(z.tuple([z.string(), z.string()])),
  updateStaffMember: multipartOperationInput(z.tuple([z.string(), z.string(), z.unknown(), z.unknown()])),
};
