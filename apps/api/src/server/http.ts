import { unstable_rethrow } from "next/navigation";
import { publishOutletChange } from "./realtime";
import { AccessError, requireOutletContext } from "./session";
import { ServiceError } from "@outlett/auth/context";

export function json(value: unknown, status = 200) {
  return Response.json(value ?? null, { status, headers: { "Cache-Control": "no-store" } });
}

export async function respond(run: () => Promise<unknown>) {
  try {
    const result = await run();
    return result instanceof Response ? result : json(result);
  } catch (error) {
    if (error instanceof ApiProblem || error instanceof AccessError) return json({ message: error.message, destination: error.destination }, error.status);
    unstable_rethrow(error);
    if (error instanceof ServiceError) return json({ message: error.message }, 400);
    console.error(error);
    return json({ message: "The request failed. Try again." }, 500);
  }
}

export class ApiProblem extends Error {
  constructor(public readonly status: number, message: string, public readonly destination?: string) {
    super(message);
  }
}

type Operation = (args: unknown[], form?: FormData) => Promise<unknown>;

export function operationHandler(operations: Record<string, Operation>, realtime = false) {
  return async (request: Request, { params }: { params: Promise<{ operation: string }> }) => respond(async () => {
    const origin = request.headers.get("origin");
    const host = request.headers.get("host");
    const trusted = (process.env.BETTER_AUTH_TRUSTED_ORIGINS ?? "").split(",").map((item) => item.trim());
    if (request.headers.get("sec-fetch-site") === "cross-site" ||
      (origin && !trusted.includes(origin) && new URL(origin).host !== host)) {
      throw new ApiProblem(403, "This request origin is not allowed.");
    }
    const { operation } = await params;
    if (!Object.hasOwn(operations, operation)) throw new ApiProblem(404, "Operation not found.");
    if (Number(request.headers.get("content-length")) > 2 * 1024 * 1024) {
      throw new ApiProblem(413, "Request exceeds the 2 MB upload limit.");
    }
    const contentType = request.headers.get("content-type") ?? "";
    let args: unknown;
    let form: FormData | undefined;
    try {
      if (contentType.startsWith("multipart/form-data")) {
        const incoming = await request.formData();
        args = JSON.parse(String(incoming.get("arguments")));
        form = new FormData();
        for (const [name, value] of incoming) {
          if (name.startsWith("field:")) form.append(name.slice(6), value);
        }
      } else if (contentType.startsWith("application/json")) {
        args = await request.json();
      }
    } catch {
      throw new ApiProblem(400, "Invalid request body.");
    }
    if (!Array.isArray(args)) throw new ApiProblem(400, "Invalid request arguments.");
    const result = await operations[operation](args, form);
    if (realtime && typeof args[0] === "string" && result && typeof result === "object" &&
        "ok" in result && result.ok && !/^(load|get|find|select|switch)/.test(operation)) {
      try {
        const { ctx } = await requireOutletContext(args[0]);
        await publishOutletChange(ctx.outletId);
      } catch (error) {
        console.error("Could not publish outlet update", error);
      }
    }
    return result;
  });
}

export function redirectTo(destination: string): never {
  throw new ApiProblem(403, "Continue to another page.", destination);
}

export function missing(): never {
  throw new ApiProblem(404, "Page not found.");
}
