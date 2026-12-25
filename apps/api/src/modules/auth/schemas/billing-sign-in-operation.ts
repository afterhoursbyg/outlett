import { pinSchema } from "@outlett/validators/accounts";
import { z } from "zod";
import { operationInput } from "../../../server/operation-schema";
import { isBillingAppMode, type BillingAppMode } from "@outlett/auth/billing-permissions";

export const billingSignInOperationSchemas = {
  checkOutletCode: operationInput(z.tuple([z.string()])),
  resolveSignedInDestination: operationInput(z.tuple([z.string(), z.custom<BillingAppMode>(isBillingAppMode), pinSchema.nullable().optional()])),
};
