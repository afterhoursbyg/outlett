import { toNextJsHandler } from "better-auth/next-js";

import { auth } from "@outlett/auth/auth";
import { authHeaders, frontendOrigin } from "@/server/frontend-proxy";

const handlers = toNextJsHandler(auth);

function withFrontendOrigin(request: Request) {
  const origin = frontendOrigin(request.headers);
  if (!origin) return request;
  const { pathname, search } = new URL(request.url);
  const url = new URL(origin);
  url.pathname = pathname;
  url.search = search;
  return new Request(new Request(url, request), { headers: authHeaders(request.headers, origin) });
}

export const GET = (request: Request) => handlers.GET(withFrontendOrigin(request));
export const POST = (request: Request) => handlers.POST(withFrontendOrigin(request));
