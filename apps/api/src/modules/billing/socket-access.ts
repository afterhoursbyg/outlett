import { isBillingAppMode } from "@outlett/auth/billing-permissions";
import { runRequest } from "../../server/request-context";
import { ApiProblem } from "../../server/errors";
import { requireBillingContext } from "./context";

export async function authorizeBillingSocket(headers: Headers, input: Record<string, unknown>) {
  const { outletSlug, mode } = input;
  if (typeof outletSlug !== "string" || !outletSlug || outletSlug.length > 200 || !isBillingAppMode(mode)) {
    throw new ApiProblem(400, "Invalid billing subscription.");
  }
  const { ctx } = await runRequest({ headers, after: [] }, () => requireBillingContext(outletSlug, mode));
  return ctx.outletId;
}
