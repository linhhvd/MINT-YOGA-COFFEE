/**
 * Một lượt chat: Gemini + lưu R2 + webhook phiên khách mới.
 * GET /bot không có session_id: giữ hành vi cũ, không lưu, không webhook.
 */

import { requireAdmin } from "./auth.js";
import {
  CHAT_SOURCE_ADMIN,
  CHAT_SOURCE_GUEST,
  appendChatTurn,
  historyFromSession,
  newSessionId,
  normalizeSessionId,
  readChatSession,
} from "./chat-store.mjs";
import { scheduleWebhook, sendSessionStartedWebhook } from "./chat-webhook.mjs";

export async function chatRequestSource(request, env) {
  const header = request.headers.get("Authorization") || "";
  if (!/^Bearer\s+\S+/i.test(header)) return CHAT_SOURCE_GUEST;
  const auth = await requireAdmin(request, env);
  return auth.ok ? CHAT_SOURCE_ADMIN : CHAT_SOURCE_GUEST;
}

export async function persistChatTurn(env, ctx, { sessionId, source, userText, assistantText, createIfMissing }) {
  let id = normalizeSessionId(sessionId);
  if (!id && createIfMissing) id = newSessionId();
  if (!id) return { session_id: "", session: null };
  const existing = await readChatSession(env, id);
  const session = await appendChatTurn(env, {
    sessionId: id,
    source: existing && existing.source === CHAT_SOURCE_ADMIN ? CHAT_SOURCE_ADMIN : source,
    userText,
    assistantText,
  });
  if (
    session &&
    session.source !== CHAT_SOURCE_ADMIN &&
    !session.webhook_sent &&
    Array.isArray(session.messages) &&
    session.messages.filter((row) => row.role === "user").length === 1
  ) {
    await scheduleWebhook(ctx, sendSessionStartedWebhook(env, session));
  } else if (
    session &&
    session.source !== CHAT_SOURCE_ADMIN &&
    !session.webhook_sent &&
    existing
  ) {
    /* Lần trước webhook lỗi: thử lại, claim vẫn chống gửi trùng. */
    await scheduleWebhook(ctx, sendSessionStartedWebhook(env, session));
  }
  return { session_id: (session && session.session_id) || id, session };
}

export async function historyForSession(env, sessionId, fallbackHistory) {
  const id = normalizeSessionId(sessionId);
  if (!id) return fallbackHistory;
  const session = await readChatSession(env, id);
  if (session && Array.isArray(session.messages) && session.messages.length) {
    return historyFromSession(session);
  }
  return fallbackHistory;
}
