import { authForHeaders } from "@outlett/auth/auth";
import { allowedAuthPath } from "../route-policy";
import { ApiProblem, respond } from "../../../server/http";
import { limitRequestBody } from "../../../server/request-body";
import { limitPublicAttempts } from "../services/outlet-lookup-limit";

function handle(request: Request) {
  return respond(async () => {
    const path = allowedAuthPath(new URL(request.url).pathname, request.method);
    if (!path) throw new ApiProblem(404, "Authentication endpoint not found.");
    const bounded = await limitRequestBody(request, 16 * 1024);
    if (!bounded) throw new ApiProblem(413, "Request body exceeds the size limit.");

    if (path.startsWith("/sign-in/") || path === "/change-password") {
      await limitPublicAttempts(request.headers, "sign-in", 60, "Too many sign-in attempts. Wait five minutes and try again.");
    } else if (path.startsWith("/two-factor/")) {
      await limitPublicAttempts(request.headers, "two-factor", 60, "Too many verification attempts. Wait five minutes and try again.");
    }
    return authForHeaders(request.headers).handler(bounded);
  });
}

export const GET = handle;
export const POST = handle;
