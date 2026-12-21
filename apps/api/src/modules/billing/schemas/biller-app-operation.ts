import { z } from "zod";
import { multipartOperationInput, operationInput } from "../../../server/operation-schema";
import { BILLING_ROLES } from "@outlett/auth/billing-permissions";

export const billerAppOperationSchemas = {
  saveTableAction: multipartOperationInput(z.tuple([z.string(), z.string().nullable(), z.unknown(), z.unknown()])),
  toggleTableAction: operationInput(z.tuple([z.string(), z.string(), z.boolean()])),
  deleteTableAction: operationInput(z.tuple([z.string(), z.string()])),
  saveBillingPermissionsAction: operationInput(z.tuple([z.string(), z.string(), z.enum(BILLING_ROLES), z.array(z.unknown())])),
  setBillingRoleAction: operationInput(z.tuple([z.string(), z.string(), z.enum(BILLING_ROLES), z.array(z.unknown()).nullable()])),
};
