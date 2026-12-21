import { postOperation } from "@outlett/api-client";
import type * as Operations from "@outlett/types/dashboard/team";


export const createStaffUser = (...args: Parameters<typeof Operations.createStaffUser>) =>
  postOperation<Awaited<ReturnType<typeof Operations.createStaffUser>>>("/api/dashboard/team/createStaffUser", args);

export const unlockStaffUser = (...args: Parameters<typeof Operations.unlockStaffUser>) =>
  postOperation<Awaited<ReturnType<typeof Operations.unlockStaffUser>>>("/api/dashboard/team/unlockStaffUser", args);

export const resetStaffPin = (...args: Parameters<typeof Operations.resetStaffPin>) =>
  postOperation<Awaited<ReturnType<typeof Operations.resetStaffPin>>>("/api/dashboard/team/resetStaffPin", args);

export const updateStaffMember = (...args: Parameters<typeof Operations.updateStaffMember>) =>
  postOperation<Awaited<ReturnType<typeof Operations.updateStaffMember>>>("/api/dashboard/team/updateStaffMember", args);

export const removeStaffMember = (...args: Parameters<typeof Operations.removeStaffMember>) =>
  postOperation<Awaited<ReturnType<typeof Operations.removeStaffMember>>>("/api/dashboard/team/removeStaffMember", args);
