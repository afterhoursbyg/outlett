import { apiUrl } from "./origin";

export class ApiError extends Error {
  constructor(public readonly status: number, message: string, public readonly destination?: string) {
    super(message);
  }
}

export function apiFetch(path: string, init?: RequestInit) {
  return fetch(apiUrl(path), {
    ...init,
    credentials: "include",
    redirect: "manual",
    cache: "no-store",
  });
}

export async function apiJson<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  headers.set("Accept", "application/json");
  const response = await apiFetch(path, { ...init, headers });
  if (response.type === "opaqueredirect") throw new ApiError(401, "Please sign in.", "/sign-in");
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(response.status, body?.message ?? "The request failed. Try again.", body?.destination);
  return body as T;
}

export async function postOperation<T>(path: string, args: readonly unknown[]): Promise<T> {
  const form = args.find((arg): arg is FormData => arg instanceof FormData);
  if (!form) return finish({
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(args),
  });
  const body = new FormData();
  body.set("arguments", JSON.stringify(args.map((arg) => arg instanceof FormData ? null : arg)));
  for (const [name, value] of form) body.append(`field:${name}`, value);
  return finish({ method: "POST", body });

  async function finish(init: RequestInit) {
    const result = await apiJson<T>(path, init);
    const operation = path.split("/").at(-1) ?? "";
    if (result && typeof result === "object" && "ok" in result && result.ok && !/^(load|get|check|resolve|find)/.test(operation)) {
      window.dispatchEvent(new Event("outlett:changed"));
    }
    return result;
  }
}
