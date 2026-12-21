import { z } from "zod";
import { multipartOperationInput, operationInput } from "../../../server/operation-schema";

export const adminOperationSchemas = {
  createOutletWithOwner: multipartOperationInput(z.tuple([z.unknown(), z.unknown()])),
  createOutletUser: multipartOperationInput(z.tuple([z.unknown(), z.unknown()])),
  setOutletStatus: operationInput(z.tuple([z.string(), z.string()])),
};
