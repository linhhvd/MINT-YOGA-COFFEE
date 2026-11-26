/**
 * Mint backend (Cloudflare Worker):
 * - POST /exchange — GitHub OAuth code → access_token (admin)
 * - GET  /bot      — Mint Bot → Gemini (key chỉ trên Worker)
 * - GET  /api/health — probe KV (MINT_DATA) + R2 (MINT_MEDIA)
 *
 * Secrets (wrangler secret put):
 *   GITHUB_CLIENT_SECRET, GEMINI_API_KEY_1, GEMINI_API_KEY_2
 */

import { handleBotRequest } from "./bot.js";
import { handleApiRequest } from "./api.js";

function corsHeaders(origin, allowedRaw, methods) {
  const allowed = String(allowedRaw || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const ok =
    origin &&
    allowed.some((item) => origin === item || origin.startsWith(`${item}/`));
  const headers = {
    "Access-Control-Allow-Methods": methods || "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    Vary: "Origin",
  };
  if (ok) headers["Access-Control-Allow-Origin"] = origin;
  return { ok: Boolean(ok), headers };
}

function json(data, status, extraHeaders) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...(extraHeaders || {}),
    },
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin") || "";
    const path = url.pathname.replace(/\/$/, "") || "/";

    /* —— Data API (KV / R2) —— */
    if (path === "/api" || path.startsWith("/api/")) {
      const { ok: originOk, headers: cors } = corsHeaders(
        origin,
        env.ALLOWED_ORIGINS,
        "GET, HEAD, PUT, POST, DELETE, OPTIONS"
      );
      if (request.method === "OPTIONS") {
        return new Response(null, { status: originOk ? 204 : 403, headers: cors });
      }
      /* Health cho phép không Origin (curl); trình duyệt vẫn check origin nếu có. */
      if (origin && !originOk && path !== "/api/health" && path !== "/api") {
        return json({ error: "origin_not_allowed" }, 403, cors);
      }
      return handleApiRequest(request, env, origin ? cors : {}, path);
    }

    /* —— Mint Bot —— */
    if (path === "/bot") {
      const { ok: originOk, headers: cors } = corsHeaders(
        origin,
        env.ALLOWED_ORIGINS,
        "GET, OPTIONS"
      );
      if (request.method === "OPTIONS") {
        return new Response(null, { status: originOk ? 204 : 403, headers: cors });
      }
      if (request.method !== "GET") {
        return json({ error: "method_not_allowed" }, 405, cors);
      }
      if (origin && !originOk) {
        return json({ error: "origin_not_allowed" }, 403, cors);
      }
      const payload = await handleBotRequest(request, env);
      return json(payload, 200, origin ? cors : undefined);
    }

    /* —— GitHub OAuth exchange —— */
    const { ok: originOk, headers: cors } = corsHeaders(
      origin,
      env.ALLOWED_ORIGINS,
      "POST, OPTIONS"
    );

    if (request.method === "OPTIONS" && path === "/exchange") {
      return new Response(null, { status: originOk ? 204 : 403, headers: cors });
    }

    if (request.method === "GET" && path === "/") {
      return json(
        {
          ok: true,
          service: "mint-oauth-exchange",
          routes: ["/exchange", "/bot", "/api/health"],
        },
        200
      );
    }

    if (request.method !== "POST" || path !== "/exchange") {
      return json({ error: "not_found" }, 404, cors);
    }

    if (!originOk) {
      return json({ error: "origin_not_allowed" }, 403, cors);
    }

    const clientId = env.GITHUB_CLIENT_ID;
    const clientSecret = env.GITHUB_CLIENT_SECRET;
    if (!clientId || !clientSecret) {
      return json({ error: "server_misconfigured" }, 500, cors);
    }

    let body;
    try {
      body = await request.json();
    } catch (error) {
      return json({ error: "invalid_json" }, 400, cors);
    }

    const code = String((body && body.code) || "").trim();
    const redirectUri = String((body && body.redirect_uri) || "").trim();
    if (!code || !redirectUri) {
      return json({ error: "missing_code_or_redirect_uri" }, 400, cors);
    }

    const tokenRes = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        client_id: clientId,
        client_secret: clientSecret,
        code,
        redirect_uri: redirectUri,
      }),
    });

    const tokenJson = await tokenRes.json().catch(() => ({}));
    if (!tokenRes.ok || !tokenJson.access_token) {
      return json(
        {
          error: "token_exchange_failed",
          detail: tokenJson.error || tokenJson.error_description || null,
        },
        400,
        cors
      );
    }

    return json(
      {
        access_token: tokenJson.access_token,
        token_type: tokenJson.token_type || "bearer",
        scope: tokenJson.scope || "",
      },
      200,
      cors
    );
  },
};
