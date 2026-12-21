import { isIP } from "node:net";

/** Self-hosted deployments must bind the API privately and overwrite this header at the proxy. */
export function clientIp(headers: Headers, env: Record<string, string | undefined> = process.env) {
  if (env.OUTLETT_TRUST_PROXY !== "1") return undefined;
  const value = headers.get("x-outlett-client-ip")?.trim();
  return value && isIP(value) ? value : undefined;
}
