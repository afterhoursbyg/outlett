import { ApiProblem, operationHandler } from "@/server/http";
import * as operations from "@/server/operations/dashboard/salaries";

export const POST = operationHandler({
  loadMySalaryLogsAction: async (args) => {
    if (args.length !== 2 || typeof args[0] !== "string" || typeof args[1] !== "string") throw new ApiProblem(400, "Invalid request arguments.");
    return operations.loadMySalaryLogsAction(...([args[0] ?? null, args[1] ?? null] as Parameters<typeof operations.loadMySalaryLogsAction>));
  },
  loadSalaryLogsAction: async (args) => {
    if (args.length !== 2 || typeof args[0] !== "string" || typeof args[1] !== "string") throw new ApiProblem(400, "Invalid request arguments.");
    return operations.loadSalaryLogsAction(...([args[0] ?? null, args[1] ?? null] as Parameters<typeof operations.loadSalaryLogsAction>));
  },
  setMonthlySalaryAction: async (args, form) => {
    if (args.length !== 4 || typeof args[0] !== "string" || typeof args[1] !== "string" || !form) throw new ApiProblem(400, "Invalid request arguments.");
    return operations.setMonthlySalaryAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null, form] as Parameters<typeof operations.setMonthlySalaryAction>));
  },
  settleSalaryAction: async (args, form) => {
    if (args.length !== 4 || typeof args[0] !== "string" || typeof args[1] !== "string" || !form) throw new ApiProblem(400, "Invalid request arguments.");
    return operations.settleSalaryAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null, form] as Parameters<typeof operations.settleSalaryAction>));
  },
  markSalaryUnpaidAction: async (args) => {
    if (args.length !== 3 || typeof args[0] !== "string" || typeof args[1] !== "string" || typeof args[2] !== "string") throw new ApiProblem(400, "Invalid request arguments.");
    return operations.markSalaryUnpaidAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null] as Parameters<typeof operations.markSalaryUnpaidAction>));
  },
  addAdvanceAction: async (args, form) => {
    if (args.length !== 4 || typeof args[0] !== "string" || typeof args[1] !== "string" || !form) throw new ApiProblem(400, "Invalid request arguments.");
    return operations.addAdvanceAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null, form] as Parameters<typeof operations.addAdvanceAction>));
  },
  editAdvanceAction: async (args, form) => {
    if (args.length !== 4 || typeof args[0] !== "string" || typeof args[1] !== "string" || !form) throw new ApiProblem(400, "Invalid request arguments.");
    return operations.editAdvanceAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null, form] as Parameters<typeof operations.editAdvanceAction>));
  },
  deleteAdvanceAction: async (args) => {
    if (args.length !== 2 || typeof args[0] !== "string" || typeof args[1] !== "string") throw new ApiProblem(400, "Invalid request arguments.");
    return operations.deleteAdvanceAction(...([args[0] ?? null, args[1] ?? null] as Parameters<typeof operations.deleteAdvanceAction>));
  },
  decideRequestAction: async (args) => {
    if (args.length !== 4 || typeof args[0] !== "string" || typeof args[1] !== "string" || typeof args[3] !== "string") throw new ApiProblem(400, "Invalid request arguments.");
    return operations.decideRequestAction(...([args[0] ?? null, args[1] ?? null, args[2] ?? null, args[3] ?? null] as Parameters<typeof operations.decideRequestAction>));
  },
}, true);
