import { z } from "zod";
import { multipartOperationInput, operationInput } from "../../../server/operation-schema";

export const salariesOperationSchemas = {
  loadMySalaryLogsAction: operationInput(z.tuple([z.string(), z.string()])),
  loadSalaryLogsAction: operationInput(z.tuple([z.string(), z.string()])),
  setMonthlySalaryAction: multipartOperationInput(z.tuple([z.string(), z.string(), z.unknown(), z.unknown()])),
  settleSalaryAction: multipartOperationInput(z.tuple([z.string(), z.string(), z.unknown(), z.unknown()])),
  markSalaryUnpaidAction: operationInput(z.tuple([z.string(), z.string(), z.string()])),
  addAdvanceAction: multipartOperationInput(z.tuple([z.string(), z.string(), z.unknown(), z.unknown()])),
  editAdvanceAction: multipartOperationInput(z.tuple([z.string(), z.string(), z.unknown(), z.unknown()])),
  deleteAdvanceAction: operationInput(z.tuple([z.string(), z.string()])),
  decideRequestAction: operationInput(z.tuple([z.string(), z.string(), z.unknown(), z.string()])),
};
