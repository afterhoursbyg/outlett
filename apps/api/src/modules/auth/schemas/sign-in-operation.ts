import { z } from "zod";
import { operationInput } from "../../../server/operation-schema";

export const signInOperationSchemas = {
  checkOutletCode: operationInput(z.tuple([z.string()])),
  resolveSignedInDestination: operationInput(z.tuple([z.string()])),
};
