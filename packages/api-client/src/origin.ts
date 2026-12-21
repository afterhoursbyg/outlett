const env = (import.meta as ImportMeta & { env?: { VITE_API_URL?: string; DEV?: boolean } }).env;
const localHost = typeof window !== "undefined" && window.location.hostname === "127.0.0.1" ? "127.0.0.1" : "localhost";
const configured = env?.VITE_API_URL?.trim() || (env?.DEV ? `http://${localHost}:3003` : "https://api.outlett.in");
const url = new URL(configured);

if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
  throw new Error("VITE_API_URL must be an HTTP(S) origin.");
}

export const apiOrigin = url.origin;

export function apiUrl(path: string) {
  const target = new URL(path, apiOrigin);
  if (target.origin !== apiOrigin || !target.pathname.startsWith("/api/")) {
    throw new Error("Expected an Outlett API path.");
  }
  return target.href;
}
