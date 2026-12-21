import { createHash } from "node:crypto";

export const authUrl = new URL(process.env.BETTER_AUTH_URL || "http://localhost:3003").origin;

function loadTrustedOrigins() {
  const origins = new Set([authUrl]);
  for (const entry of (process.env.ALLOWED_ORIGINS || process.env.BETTER_AUTH_TRUSTED_ORIGINS || "").split(",")) {
    const origin = entry.trim();
    if (!origin) continue;
    const url = new URL(origin);
    if (url.origin !== origin || !["http:", "https:"].includes(url.protocol) || origin.includes("*")) {
      throw new Error("ALLOWED_ORIGINS (or BETTER_AUTH_TRUSTED_ORIGINS) must contain exact HTTP(S) origins.");
    }
    origins.add(origin);
  }
  if (process.env.NODE_ENV !== "production") {
    for (const host of ["localhost", "127.0.0.1"]) {
      for (const port of [3000, 3001, 3002, 3003]) origins.add(`http://${host}:${port}`);
    }
  }
  return origins;
}

export const trustedOrigins = loadTrustedOrigins();

export const secureCookies = authUrl.startsWith("https://");

export function requestAuthOrigin(headers: Headers) {
  const origin = headers.get("origin");
  return origin && trustedOrigins.has(origin) ? origin : authUrl;
}

export function cookieNamespace(origin: string) {
  const id = createHash("sha256").update(origin).digest("hex").slice(0, 24);
  return `${secureCookies ? "__Host-" : ""}outlett-${id}`;
}
