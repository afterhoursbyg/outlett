import { requireBillingContext } from "./context";
import { respond } from "../../server/http";

type Billing = Awaited<ReturnType<typeof requireBillingContext>>;

/** JSON endpoint for the client cache: signed-in billing context, then the service call. Service refusals come back as 400 with a message. */
export async function billingJson<T>(outletSlug: string, fn: (billing: Billing) => Promise<T>) {
  return respond(async () => fn(await requireBillingContext(outletSlug)));
}

