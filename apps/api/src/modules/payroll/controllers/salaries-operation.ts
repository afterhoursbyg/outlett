import { parseOperationInput } from "../../../server/operation-schema";
import { salariesOperationSchemas } from "../schemas/salaries-operation";
import { operationHandler } from "../../../server/http";
import * as operations from "../operations/salaries";

export const POST = operationHandler({
  loadMySalaryLogsAction: async (rawArgs) => {
    const { args } = parseOperationInput(salariesOperationSchemas.loadMySalaryLogsAction, rawArgs);
    return operations.loadMySalaryLogsAction(...([args[0] ?? null, args[1] ?? null] as Parameters<typeof operations.loadMySalaryLogsAction>));
  },
  loadSalaryLogsAction: async (rawArgs) => {
    const { args } = parseOperationInput(salariesOperationSchemas.loadSalaryLogsAction, rawArgs);
    return operations.loadSalaryLogsAction(...([args[0] ?? null, args[1] ?? null] as Parameters<typeof operations.loadSalaryLogsAction>));
  },
  setMonthlySalaryAction: async (rawArgs, rawForm) => {
    const { args, form } = parseOperationInput(salariesOperationSchemas.setMonthlySalaryAction, rawArgs, rawForm);
    return operations.setMonthlySalaryAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null, form] as Parameters<typeof operations.setMonthlySalaryAction>));
  },
  settleSalaryAction: async (rawArgs, rawForm) => {
    const { args, form } = parseOperationInput(salariesOperationSchemas.settleSalaryAction, rawArgs, rawForm);
    return operations.settleSalaryAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null, form] as Parameters<typeof operations.settleSalaryAction>));
  },
  markSalaryUnpaidAction: async (rawArgs) => {
    const { args } = parseOperationInput(salariesOperationSchemas.markSalaryUnpaidAction, rawArgs);
    return operations.markSalaryUnpaidAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null] as Parameters<typeof operations.markSalaryUnpaidAction>));
  },
  addAdvanceAction: async (rawArgs, rawForm) => {
    const { args, form } = parseOperationInput(salariesOperationSchemas.addAdvanceAction, rawArgs, rawForm);
    return operations.addAdvanceAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null, form] as Parameters<typeof operations.addAdvanceAction>));
  },
  editAdvanceAction: async (rawArgs, rawForm) => {
    const { args, form } = parseOperationInput(salariesOperationSchemas.editAdvanceAction, rawArgs, rawForm);
    return operations.editAdvanceAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null, form] as Parameters<typeof operations.editAdvanceAction>));
  },
  deleteAdvanceAction: async (rawArgs) => {
    const { args } = parseOperationInput(salariesOperationSchemas.deleteAdvanceAction, rawArgs);
    return operations.deleteAdvanceAction(...([args[0] ?? null, args[1] ?? null] as Parameters<typeof operations.deleteAdvanceAction>));
  },
  decideRequestAction: async (rawArgs) => {
    const { args } = parseOperationInput(salariesOperationSchemas.decideRequestAction, rawArgs);
    return operations.decideRequestAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null, args[3] ?? null] as Parameters<typeof operations.decideRequestAction>));
  },
});
