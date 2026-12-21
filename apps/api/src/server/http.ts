import { ServiceError } from "@outlett/auth/context";
import { ApiProblem } from "./errors";
import { limitRequestBody } from "./request-body";

export { ApiProblem } from "./errors";

export function json(value: unknown, status = 200, headers: Record<string, string> = {}) {
  return Response.json(value ?? null, { status, headers: { ...headers, "Cache-Control": "no-store" } });
}

export async function respond(run: () => Promise<unknown>) {
  try {
    const result = await run();
    return result instanceof Response ? result : json(result);
  } catch (error) {
    if (error instanceof ApiProblem) return json({ message: error.message, destination: error.destination }, error.status, error.headers);
    if (error instanceof ServiceError) return json({ message: error.message }, 400);
    console.error(error);
    return json({ message: "The request failed. Try again." }, 500);
  }
}

type Operation = (args: unknown[], form: FormData | undefined, request: Request) => Promise<unknown>;

export function operationHandler(operations: Record<string, Operation>) {
  return async (request: Request, { params }: { params: { operation: string } }) => respond(async () => {
    const { operation } = params;
    if (!Object.hasOwn(operations, operation)) throw new ApiProblem(404, "Operation not found.");
    const bounded = await limitRequestBody(request, 2 * 1024 * 1024);
    if (!bounded) {
      throw new ApiProblem(413, "Request exceeds the 2 MB upload limit.");
    }
    const contentType = request.headers.get("content-type") ?? "";
    let args: unknown;
    let form: FormData | undefined;
    try {
      if (contentType.startsWith("multipart/form-data")) {
        const incoming = await bounded.formData();
        args = JSON.parse(String(incoming.get("arguments")));
        form = new FormData();
        for (const [name, value] of incoming) {
          if (name.startsWith("field:")) form.append(name.slice(6), value);
        }
      } else if (contentType.startsWith("application/json")) {
        args = await bounded.json();
      }
    } catch {
      throw new ApiProblem(400, "Invalid request body.");
    }
    if (!Array.isArray(args)) throw new ApiProblem(400, "Invalid request arguments.");
    return operations[operation](args, form, request);
  });
}

export function redirectTo(destination: string): never {
  throw new ApiProblem(403, "Continue to another page.", destination);
}

export function missing(): never {
  throw new ApiProblem(404, "Page not found.");
}
