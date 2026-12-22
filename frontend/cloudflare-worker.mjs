import app from "./.open-next/worker.js";
import common from "./.open-next/common-headers.json";

const revalidate = "public, max-age=0, must-revalidate";

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === "/health" || url.pathname === "/api" || url.pathname.startsWith("/api/")) {
      // Use a configured origin, never a URL assembled from request-controlled text.
      const target = new URL(env.BACKEND_URL);
      target.pathname = url.pathname;
      target.search = url.search;
      const headers = new Headers(request.headers);
      headers.delete("host");
      headers.delete("forwarded");
      headers.delete("x-forwarded-for");
      headers.delete("x-real-ip");
      headers.set("x-forwarded-host", url.host);
      headers.set("x-forwarded-proto", "https");
      const ip = request.headers.get("cf-connecting-ip");
      if (ip) headers.set("x-forwarded-for", ip);
      // Stream requests and responses without parsing cookies, uploads or signed webhook bodies.
      const res = await fetch(target, {
        method: request.method, body: request.body, headers, redirect: "manual"
      });
      const response = new Response(res.body, res);
      // Vercel adds this header to the branch alias only.
      if (url.pathname === "/health" && response.headers.get("x-robots-tag") === "noindex") {
        response.headers.delete("x-robots-tag");
      }
      response.headers.set("Strict-Transport-Security", common["Strict-Transport-Security"]);
      const location = response.headers.get("location");
      if (location && location.startsWith(target.origin + "/")) {
        response.headers.set("location", url.origin + location.slice(target.origin.length));
      }
      return response;
    }
    const result = await app.fetch(request, env, ctx);
    const response = new Response(result.body, result);
    const headers = response.headers;
    // Only public pre-rendered responses carry Vercel's static resource headers.
    const prerendered = headers.has("x-nextjs-prerender");
    if (prerendered || headers.get("x-nextjs-cache") === "HIT") {
      headers.set("Access-Control-Allow-Origin", "*");
    }
    headers.delete("x-nextjs-cache");
    if (prerendered) headers.set("x-nextjs-prerender", "1");
    if (prerendered && result.status === 404) {
      headers.delete("x-nextjs-prerender");
      headers.delete("x-nextjs-stale-time");
      headers.delete("Vary");
    }
    const redirect = result.status === 308 && !headers.has("content-type") && headers.has("location");
    if (redirect) {
      headers.set("Content-Type", "text/plain");
      headers.set("Refresh", "0;url=" + headers.get("location"));
      if (!url.pathname.endsWith("/")) {
        for (const [key, value] of Object.entries(common)) headers.set(key, value);
      }
    }
    headers.set("Strict-Transport-Security", common["Strict-Transport-Security"]);
    if (redirect || headers.get("cache-control") === "s-maxage=31536000" ||
        (result.status === 404 && prerendered)) {
      headers.set("Cache-Control", revalidate);
    }
    if (redirect && request.method !== "HEAD") {
      headers.delete("Content-Length");
      return new Response("Redirecting...\n", { status: result.status, headers });
    }
    return response;
  }
};
