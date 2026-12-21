import { authorizeRead, type RequestContext } from "@outlett/auth/context";
import { findOutletSettings } from "../repositories/settings";

export function getOutletSettings(ctx: RequestContext) {
  authorizeRead(ctx, "stock:read");
  return findOutletSettings(ctx);
}
