import { postOperation } from "@outlett/api-client";
import type * as Operations from "@outlett/types/dashboard/salaries";


export const loadMySalaryLogsAction = (...args: Parameters<typeof Operations.loadMySalaryLogsAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.loadMySalaryLogsAction>>>("/api/dashboard/salaries/loadMySalaryLogsAction", args);

export const loadSalaryLogsAction = (...args: Parameters<typeof Operations.loadSalaryLogsAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.loadSalaryLogsAction>>>("/api/dashboard/salaries/loadSalaryLogsAction", args);

export const setMonthlySalaryAction = (...args: Parameters<typeof Operations.setMonthlySalaryAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.setMonthlySalaryAction>>>("/api/dashboard/salaries/setMonthlySalaryAction", args);

export const settleSalaryAction = (...args: Parameters<typeof Operations.settleSalaryAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.settleSalaryAction>>>("/api/dashboard/salaries/settleSalaryAction", args);

export const markSalaryUnpaidAction = (...args: Parameters<typeof Operations.markSalaryUnpaidAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.markSalaryUnpaidAction>>>("/api/dashboard/salaries/markSalaryUnpaidAction", args);

export const addAdvanceAction = (...args: Parameters<typeof Operations.addAdvanceAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.addAdvanceAction>>>("/api/dashboard/salaries/addAdvanceAction", args);

export const editAdvanceAction = (...args: Parameters<typeof Operations.editAdvanceAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.editAdvanceAction>>>("/api/dashboard/salaries/editAdvanceAction", args);

export const deleteAdvanceAction = (...args: Parameters<typeof Operations.deleteAdvanceAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.deleteAdvanceAction>>>("/api/dashboard/salaries/deleteAdvanceAction", args);

export const decideRequestAction = (...args: Parameters<typeof Operations.decideRequestAction>) =>
  postOperation<Awaited<ReturnType<typeof Operations.decideRequestAction>>>("/api/dashboard/salaries/decideRequestAction", args);
