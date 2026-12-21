import type { Request as ExpressRequest, Response as ExpressResponse } from "express";
import { Readable } from "node:stream";
import type { ReadableStream as NodeReadableStream } from "node:stream/web";
import { pipeline } from "node:stream/promises";
import { authUrl } from "@outlett/auth/origins";
import { runRequest } from "./request-context";

type Handler<Params> = (request: Request, context: { params: Params }) => Response | Promise<Response>;
type Methods<Params> = { GET?: Handler<Params>; POST?: Handler<Params> };

export type MountRoute = <Params>(path: string, handlers: Methods<Params>) => void;

export function incomingHeaders(request: Pick<ExpressRequest, "headers">) {
  const headers = new Headers();
  for (const [name, value] of Object.entries(request.headers)) {
    for (const entry of Array.isArray(value) ? value : [value]) {
      if (entry !== undefined) headers.append(name, entry);
    }
  }
  return headers;
}

export async function serveRoute<Params>(
  request: ExpressRequest,
  response: ExpressResponse,
  handler: Handler<Params>,
  defer: (task: () => Promise<void>) => void,
) {
  const controller = new AbortController();
  const abort = () => controller.abort();
  response.once("close", abort);
  const headers = incomingHeaders(request);
  // Canceling a body reader must leave the socket available for the error response.
  const body = request.method === "GET" || request.method === "HEAD"
    ? undefined
    : Readable.toWeb(Readable.from(request.iterator({ destroyOnReturn: false })));
  const webRequest = new Request(authUrl + request.originalUrl, {
    method: request.method,
    headers,
    body,
    signal: controller.signal,
    ...(body ? { duplex: "half" } : {}),
  } as RequestInit);
  const after: (() => Promise<void>)[] = [];

  try {
    const result = await runRequest({ headers, response, after }, () =>
      handler(webRequest, { params: request.params as Params }),
    );
    if (controller.signal.aborted) {
      await result.body?.cancel();
      return;
    }

    response.status(result.status);
    for (const [name, value] of result.headers) {
      if (name === "set-cookie") continue;
      if (name === "vary") response.vary(value);
      else if (name === "cache-control") {
        if (value.includes("no-transform")) response.setHeader(name, "private, no-store, no-transform");
      } else response.setHeader(name, value);
    }
    for (const cookie of result.headers.getSetCookie()) response.append("Set-Cookie", cookie);

    if (!result.body || request.method === "HEAD") {
      await result.body?.cancel();
      response.end();
      return;
    }

    response.flushHeaders();
    await pipeline(Readable.fromWeb(result.body as unknown as NodeReadableStream<Uint8Array>), response);
  } catch (error) {
    if (!controller.signal.aborted) throw error;
  } finally {
    response.off("close", abort);
    for (const task of after) defer(task);
  }
}
