import { AsyncLocalStorage } from "node:async_hooks";
import type { CookieOptions, Response } from "express";

type RequestContext = {
  headers: Headers;
  response?: Response;
  after: (() => Promise<void>)[];
};

const requests = new AsyncLocalStorage<RequestContext>();

export function runRequest<T>(context: RequestContext, handler: () => T): T {
  return requests.run(context, handler);
}

function currentRequest() {
  const context = requests.getStore();
  if (!context) throw new Error("No active HTTP request.");
  return context;
}

export function requestHeaders() {
  return currentRequest().headers;
}

export function requestCookie(name: string) {
  for (const pair of requestHeaders().get("cookie")?.split(";") ?? []) {
    const separator = pair.indexOf("=");
    if (separator < 0 || pair.slice(0, separator).trim() !== name) continue;
    try {
      return decodeURIComponent(pair.slice(separator + 1).trim());
    } catch {
      return undefined;
    }
  }
}

export function setResponseCookie(name: string, value: string, options: CookieOptions) {
  const { response } = currentRequest();
  if (!response) throw new Error("No active HTTP response.");
  response.cookie(name, value, options);
}

export function afterResponse(task: () => Promise<void>) {
  currentRequest().after.push(task);
}
