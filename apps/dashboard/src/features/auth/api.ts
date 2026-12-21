import { postOperation } from "@outlett/api-client";
import type * as Operations from "@outlett/types/dashboard/sign-in";


export const checkOutletCode = (...args: Parameters<typeof Operations.checkOutletCode>) =>
  postOperation<Awaited<ReturnType<typeof Operations.checkOutletCode>>>("/api/dashboard/sign-in/checkOutletCode", args);

export const resolveSignedInDestination = (...args: Parameters<typeof Operations.resolveSignedInDestination>) =>
  postOperation<Awaited<ReturnType<typeof Operations.resolveSignedInDestination>>>("/api/dashboard/sign-in/resolveSignedInDestination", args);
