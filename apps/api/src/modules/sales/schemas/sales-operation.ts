import { z } from "zod";
import { multipartOperationInput, operationInput } from "../../../server/operation-schema";

export const salesOperationSchemas = {
  saveSaleAction: multipartOperationInput(z.tuple([z.string(), z.unknown(), z.unknown()])),
  decideSaleRequestAction: operationInput(z.tuple([z.string(), z.string(), z.boolean(), z.string().nullish()])),
};
