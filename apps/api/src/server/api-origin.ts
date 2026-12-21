import { trustedOrigins } from "@outlett/auth/origins";

const allowedMethods = ["GET", "HEAD", "POST"];
const preflightHeaders = new Set(["content-type"]);

export function apiOriginPolicy(method: string, requestHeaders: Headers) {
  const origin = requestHeaders.get("origin");
  const headers = new Headers({
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    Vary: "Origin",
  });
  const trusted = origin !== null && trustedOrigins.has(origin);
  if (trusted) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Credentials", "true");
  }

  if (method === "OPTIONS") {
    headers.append("Vary", "Access-Control-Request-Method, Access-Control-Request-Headers");
    const requestedMethod = requestHeaders.get("access-control-request-method");
    const requestedHeaders = (requestHeaders.get("access-control-request-headers") ?? "")
      .toLowerCase().split(",").map((header) => header.trim()).filter(Boolean);
    if (!trusted || !requestedMethod || !allowedMethods.includes(requestedMethod) ||
      requestedHeaders.some((header) => !preflightHeaders.has(header))) {
      return { headers, status: 403 };
    }
    headers.set("Access-Control-Allow-Methods", allowedMethods.join(", "));
    headers.set("Access-Control-Allow-Headers", "Content-Type");
    headers.set("Access-Control-Max-Age", "600");
    return { headers, status: 204 };
  }

  // Browser mutations must include their trusted origin, even before login.
  const safe = method === "GET" || method === "HEAD";
  const browserRequest = requestHeaders.has("sec-fetch-site") || requestHeaders.has("cookie");
  const denied = (origin !== null && !trusted) || (!safe && !trusted && browserRequest);
  return { headers, status: denied ? 403 : null };
}
