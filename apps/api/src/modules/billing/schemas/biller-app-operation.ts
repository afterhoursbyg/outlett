import { z } from "zod";
import { multipartOperationInput, operationInput } from "../../../server/operation-schema";
import { pinSchema } from "@outlett/validators/accounts";
import { BILLING_ROLES } from "@outlett/auth/billing-permissions";

export const billerAppOperationSchemas = {
  saveTableAction: multipartOperationInput(z.tuple([z.string(), z.string().nullable(), z.unknown(), z.unknown()])),
  toggleTableAction: operationInput(z.tuple([z.string(), z.string(), z.boolean()])),
  deleteTableAction: operationInput(z.tuple([z.string(), z.string()])),
  saveBillingPermissionsAction: operationInput(z.tuple([z.string(), z.string(), z.enum(BILLING_ROLES), z.array(z.unknown())])),
  changeAppPinAction: operationInput(z.tuple([z.string(), z.enum(BILLING_ROLES), z.string().min(1).max(128), pinSchema])),
  setBillingRoleAction: operationInput(z.tuple([z.string(), z.string(), z.enum(BILLING_ROLES), z.array(z.unknown()).nullable(), z.uuid().nullable().optional(), pinSchema.nullable().optional()])),
};
