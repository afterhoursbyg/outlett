import { timingSafeEqual } from "node:crypto";

export function frontendOrigin(headers: Headers) {
  const expected = process.env.OUTLETT_PROXY_SECRET;
  const supplied = headers.get("x-outlett-proxy-secret");
  const origin = headers.get("x-outlett-frontend-origin");
  if (!expected || !supplied || !origin) return null;
  const secret = Buffer.from(supplied);
  const key = Buffer.from(expected);
  if (secret.length !== key.length || !timingSafeEqual(secret, key)) return null;
  const allowed = (process.env.BETTER_AUTH_TRUSTED_ORIGINS ?? "").split(",").map((value) => value.trim());
  return origin.startsWith("https://") && allowed.includes(origin) ? origin : null;
}

export function authHeaders(headers: Headers, origin = frontendOrigin(headers)) {
  if (!origin) return headers;
  const result = new Headers(headers);
  result.set("host", new URL(origin).host);
  result.delete("x-outlett-proxy-secret");
  return result;
}
