/**
 * Worker mint-yoga-coffee.
 * /bot, /exchange, /api xử lý tại chỗ. Còn lại trả trang từ assets.
 *
 * Secrets (dashboard, không ghi file):
 *   GITHUB_CLIENT_SECRET, GEMINI_API_KEY_MINTYOGACOFFEE, GEMINI_API_KEY_LSTHUYTIEN
 */

import { handleBotRequest } from "./bot.js";
import { handleApiRequest } from "./api.js";
import {
  previewDoneUrl,
  previewErrorUrl,
  previewNonceFromState,
  PROD_OAUTH_REDIRECT,
} from "./preview-oauth.mjs";

function isMintApi(path) {
  return (
    path === "/bot" ||
    path === "/exchange" ||
    path === "/api" ||
    path.startsWith("/api/")
  );
}

function originAllowed(origin, allowedRaw) {
  if (!origin) return false;
  const allowed = String(allowedRaw || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (allowed.some((item) => origin === item || origin.startsWith(`${item}/`))) {
    return true;
  }
  /* Mọi Worker subdomain cùng account (tránh lệch ALLOWED_ORIGINS khi đổi host). */
  if (/^https:\/\/[a-z0-9-]+\.linh-hvd\.workers\.dev$/i.test(origin)) return true;
  return false;
}

function corsHeaders(origin, allowedRaw, methods, { publicRead = false } = {}) {
  const ok = publicRead
    ? Boolean(origin) || true
    : originAllowed(origin, allowedRaw);
  const headers = {
    "Access-Control-Allow-Methods": methods || "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    Vary: "Origin",
  };
  if (publicRead) {
    headers["Access-Control-Allow-Origin"] = origin || "*";
  } else if (ok && origin) {
    headers["Access-Control-Allow-Origin"] = origin;
  }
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

async function handleMintRequest(request, env, ctx) {
  const url = new URL(request.url);
  const origin = request.headers.get("Origin") || "";
  const path = url.pathname.replace(/\/$/, "") || "/";

  /* —— Data API (KV / R2) —— */
  if (path === "/api" || path.startsWith("/api/")) {
    const isRead =
      request.method === "GET" ||
      request.method === "HEAD" ||
      request.method === "OPTIONS";
    const { headers: cors } = corsHeaders(
      origin,
      env.ALLOWED_ORIGINS,
      "GET, HEAD, PUT, POST, DELETE, OPTIONS",
      { publicRead: isRead }
    );
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: cors });
    }
    /* Đọc công khai: không chặn origin. Ghi: cần origin allow + Bearer admin. */
    if (!isRead && origin && !originAllowed(origin, env.ALLOWED_ORIGINS)) {
      return json({ error: "origin_not_allowed" }, 403, cors);
    }
    const corsOut = origin || isRead ? cors : {};
    return handleApiRequest(request, env, corsOut, path, ctx);
  }

  /* —— Mint Bot —— */
  if (path === "/bot") {
    const { headers: cors } = corsHeaders(origin, env.ALLOWED_ORIGINS, "GET, OPTIONS", {
      publicRead: true,
    });
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: cors });
    }
    if (request.method !== "GET") {
      return json({ error: "method_not_allowed" }, 405, cors);
    }
    const payload = await handleBotRequest(request, env, ctx);
    return json(payload, 200, cors);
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
    const ghError = String(tokenJson.error || "").trim();
    const ghDesc = String(tokenJson.error_description || "").trim();
    if (ghError === "bad_verification_code" || ghDesc.includes("bad_verification_code")) {
      console.warn("oauth_exchange_failed", { error: ghError || "bad_verification_code" });
    } else if (ghError || ghDesc) {
      console.warn("oauth_exchange_failed", { error: ghError || ghDesc });
    }
    const userDetail =
      ghError === "bad_verification_code" || ghDesc.includes("bad_verification_code")
        ? "Mã đăng nhập đã dùng hoặc hết hạn — bấm Login lại từ trang chủ."
        : ghDesc || ghError || null;
    return json(
      {
        error: "token_exchange_failed",
        detail: userDetail,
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
}

/**
 * Login từ GitHub Pages: GitHub trả về callback CF với state `ghp.`.
 * Đổi code tại đây rồi đưa token về trang preview (fragment, không query).
 * Login trên CF không có tiền tố → để file tĩnh admin-oauth.html xử lý.
 */
async function maybeFinishPreviewOAuth(request, env) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/$/, "") || "/";
  if (path !== "/admin-oauth.html") return null;
  const nonce = previewNonceFromState(url.searchParams.get("state") || "");
  if (!nonce) return null;
  const err = url.searchParams.get("error");
  if (err) return Response.redirect(previewErrorUrl(nonce, err), 302);
  const code = String(url.searchParams.get("code") || "").trim();
  if (!code || !env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET) {
    return Response.redirect(previewErrorUrl(nonce, "token"), 302);
  }
  const tokenRes = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      client_id: env.GITHUB_CLIENT_ID,
      client_secret: env.GITHUB_CLIENT_SECRET,
      code,
      redirect_uri: PROD_OAUTH_REDIRECT,
    }),
  });
  const tokenJson = await tokenRes.json().catch(() => ({}));
  if (!tokenRes.ok || !tokenJson.access_token) {
    return Response.redirect(previewErrorUrl(nonce, "token"), 302);
  }
  return Response.redirect(previewDoneUrl(tokenJson.access_token, nonce), 302);
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/$/, "") || "/";
    if (path === "/admin-oauth.html") {
      const preview = await maybeFinishPreviewOAuth(request, env);
      if (preview) return preview;
    }
    if (isMintApi(path)) return handleMintRequest(request, env, ctx);
    return env.ASSETS.fetch(request);
  },
};
