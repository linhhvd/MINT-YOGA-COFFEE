/**
 * Webhook admin khi phiên chat khách bắt đầu.
 * Secret: MINT_ADMIN_WEBHOOK_URL, MINT_ADMIN_WEBHOOK_SECRET (optional).
 */

import { claimChatWebhook, markChatWebhookSent } from "./chat-store.mjs";

export const WEBHOOK_TIMEOUT_MS = 4000;

export function chatAdminUrl(env, sessionId) {
  const base = String((env && (env.PAGES_BASE || env.MINT_ADMIN_CHAT_BASE)) || "")
    .trim()
    .replace(/\/$/, "");
  const root = base || "https://mint-yoga-coffee.linh-hvd.workers.dev";
  return `${root}/#contact?chat_session=${encodeURIComponent(sessionId)}`;
}

export async function hmacSha256Hex(secret, text) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(String(secret)),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(String(text)));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function signWebhookBody(secret, rawBody, unixSec) {
  const t = unixSec != null ? unixSec : Math.floor(Date.now() / 1000);
  const v1 = await hmacSha256Hex(secret, `${t}.${rawBody}`);
  return `t=${t},v1=${v1}`;
}

export async function sendSessionStartedWebhook(env, session) {
  const url = String((env && env.MINT_ADMIN_WEBHOOK_URL) || "").trim();
  if (!url || !session || session.source === "admin_test") return { skipped: true };
  const claim = await claimChatWebhook(env, session.session_id);
  if (!claim.send) return { skipped: true, reason: "already" };
  const payload = {
    event: "chat.session_started",
    session_id: session.session_id,
    started_at: session.started_at,
    first_message_preview: session.first_message_preview || "",
    admin_url: chatAdminUrl(env, session.session_id),
  };
  const rawBody = JSON.stringify(payload);
  const headers = { "Content-Type": "application/json; charset=utf-8" };
  const secret = String((env && env.MINT_ADMIN_WEBHOOK_SECRET) || "").trim();
  if (secret) headers["X-Mint-Signature"] = await signWebhookBody(secret, rawBody);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers,
      body: rawBody,
      signal: AbortSignal.timeout(WEBHOOK_TIMEOUT_MS),
    });
    if (!res.ok) return { ok: false, status: res.status };
    await markChatWebhookSent(env, session.session_id);
    return { ok: true };
  } catch (error) {
    return { ok: false, error: String((error && error.message) || error).slice(0, 120) };
  }
}

export function scheduleWebhook(ctx, promise) {
  if (ctx && typeof ctx.waitUntil === "function") {
    ctx.waitUntil(promise);
    return Promise.resolve();
  }
  return promise;
}
