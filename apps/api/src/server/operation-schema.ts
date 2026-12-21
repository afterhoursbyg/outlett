import { z } from "zod";
import { ApiProblem } from "./errors";

export function operationInput<T extends z.ZodType>(args: T) {
  return z.object({ args });
}

export function multipartOperationInput<T extends z.ZodType>(args: T) {
  return z.object({ args, form: z.instanceof(FormData) });
}

export function parseOperationInput<T extends z.ZodType>(schema: T, args: unknown[], form?: FormData): z.output<T> {
  const parsed = schema.safeParse({ args, form });
  if (!parsed.success) throw new ApiProblem(400, "Invalid request arguments.");
  return parsed.data;
}
