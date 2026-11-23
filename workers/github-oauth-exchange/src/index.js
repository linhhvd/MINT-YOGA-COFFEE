/**
 * Đổi GitHub OAuth authorization code → access_token.
 * Client secret chỉ nằm trên Worker (wrangler secret), không vào Pages.
 *
 * POST /exchange  JSON { code, redirect_uri }
 * OPTIONS /exchange — CORS preflight
 */

function corsHeaders(origin, allowedRaw) {
  const allowed = String(allowedRaw || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const ok =
    origin &&
    allowed.some((item) => origin === item || origin.startsWith(`${item}/`));
  const headers = {
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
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
    const { ok: originOk, headers: cors } = corsHeaders(origin, env.ALLOWED_ORIGINS);

    if (request.method === "OPTIONS" && url.pathname === "/exchange") {
      return new Response(null, { status: originOk ? 204 : 403, headers: cors });
    }

    if (request.method === "GET" && url.pathname === "/") {
      return json({ ok: true, service: "mint-github-oauth-exchange" }, 200);
    }

    if (request.method !== "POST" || url.pathname !== "/exchange") {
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
