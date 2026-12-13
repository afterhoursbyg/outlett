export default {
  async fetch(request, env) {
    const incoming = new URL(request.url);
    if (incoming.pathname === "/sw.js") {
      const asset = await env.ASSETS.fetch(request);
      const headers = new Headers(asset.headers);
      headers.set("Cache-Control", "no-cache");
      return new Response(asset.body, { status: asset.status, headers });
    }
    if (incoming.pathname !== "/api" && !incoming.pathname.startsWith("/api/")) {
      return env.ASSETS.fetch(request);
    }

    const unavailable = () => Response.json({ message: "API unavailable." }, {
      status: 502, headers: { "Cache-Control": "no-store" },
    });
    try {
      const target = new URL(env.UPSTREAM_API_ORIGIN);
      if (target.protocol !== "https:" || target.origin === incoming.origin || !env.OUTLETT_PROXY_SECRET) return unavailable();
      target.pathname = incoming.pathname;
      target.search = incoming.search;

      const headers = new Headers(request.headers);
      headers.delete("host");
      headers.delete("forwarded");
      headers.set("X-Forwarded-Host", incoming.host);
      headers.set("X-Forwarded-Proto", "https");
      headers.set("X-Outlett-Frontend-Origin", incoming.origin);
      headers.set("X-Outlett-Proxy-Secret", env.OUTLETT_PROXY_SECRET);

      const upstream = await fetch(new Request(target, request), { headers, redirect: "manual", cache: "no-store" });
      const responseHeaders = new Headers(upstream.headers);
      responseHeaders.set("Cache-Control", "private, no-store");
      return new Response(upstream.body, { status: upstream.status, statusText: upstream.statusText, headers: responseHeaders });
    } catch {
      return unavailable();
    }
  },
};
