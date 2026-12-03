/**
 * Host tĩnh + proxy cùng origin → mint-oauth-exchange.
 * Trình duyệt nhúng (Cursor/VS Code Simple Browser) hay chặn fetch cross-origin;
 * /bot và /api qua host này vẫn gọi được Worker API.
 */
const API_ORIGIN = "https://mint-oauth-exchange.linh-hvd.workers.dev";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/$/, "") || "/";

    if (path === "/bot" || path.startsWith("/api")) {
      const target = new URL(request.url);
      target.hostname = new URL(API_ORIGIN).hostname;
      const headers = new Headers(request.headers);
      const init = {
        method: request.method,
        headers,
        redirect: "manual",
      };
      if (request.method !== "GET" && request.method !== "HEAD") {
        init.body = request.body;
      }
      return fetch(target, init);
    }

    return env.ASSETS.fetch(request);
  },
};