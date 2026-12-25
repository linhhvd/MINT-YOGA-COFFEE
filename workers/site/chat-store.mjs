/**
 * Lịch sử chat khách trên R2 bản gốc (không nháp).
 * KV eventual consistency không đủ cho cờ webhook_sent khi hai request song song.
 * R2 put onlyIf.etagMatches giống essays/_hidden.json — đủ atomic, không cần Durable Object.
 */

export const CHAT_INDEX_KEY = "chat/index.json";
export const CHAT_SESSION_PREFIX = "chat/sessions/";
export const CHAT_SOURCE_GUEST = "guest";
export const CHAT_SOURCE_ADMIN = "admin_test";
const JSON_TYPE = "application/json; charset=utf-8";
const MAX_SESSIONS = 300;
const MAX_MESSAGES = 400;
const PREVIEW_MAX = 160;
const CLAIM_TTL_MS = 30_000;

export function chatSessionKey(sessionId) {
  return CHAT_SESSION_PREFIX + sessionId + ".json";
}

export function normalizeSessionId(raw) {
  const text = String(raw || "").trim();
  if (!/^[A-Za-z0-9_-]{8,80}$/.test(text)) return "";
  return text;
}

export function newSessionId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return "s" + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

export function newMessageId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return "m" + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

export function clipPreview(text) {
  return String(text || "")
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, PREVIEW_MAX);
}

function emptyIndex() {
  return { sessions: [] };
}

async function r2GetObj(env, key) {
  if (!env || !env.MINT_MEDIA) return null;
  return env.MINT_MEDIA.get(key);
}

async function r2PutCas(env, key, body, etag) {
  const opts = { httpMetadata: { contentType: JSON_TYPE } };
  if (etag) opts.onlyIf = { etagMatches: etag };
  return env.MINT_MEDIA.put(key, body, opts);
}

export async function readChatSession(env, sessionId) {
  const id = normalizeSessionId(sessionId);
  if (!id) return null;
  const obj = await r2GetObj(env, chatSessionKey(id));
  if (!obj) return null;
  try {
    const data = JSON.parse(await obj.text());
    if (!data || typeof data !== "object") return null;
    data._etag = obj.etag || "";
    return data;
  } catch (error) {
    return null;
  }
}

async function readIndex(env) {
  const obj = await r2GetObj(env, CHAT_INDEX_KEY);
  if (!obj) return { data: emptyIndex(), etag: "" };
  try {
    const data = JSON.parse(await obj.text());
    if (!data || !Array.isArray(data.sessions)) return { data: emptyIndex(), etag: obj.etag || "" };
    return { data, etag: obj.etag || "" };
  } catch (error) {
    return { data: emptyIndex(), etag: obj.etag || "" };
  }
}

function lastGuestFromMessages(session) {
  const messages = Array.isArray(session.messages) ? session.messages : [];
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const row = messages[i];
    if (row && row.role === "user") {
      return {
        at: row.at || session.updated_at || session.started_at,
        preview: clipPreview(row.text),
      };
    }
  }
  return {
    at: session.started_at || session.updated_at,
    preview: clipPreview(session.first_message_preview || ""),
  };
}

function sessionSummary(session) {
  const lastGuest = lastGuestFromMessages(session);
  return {
    session_id: session.session_id,
    source: session.source,
    started_at: session.started_at,
    updated_at: session.updated_at,
    first_message_preview: session.first_message_preview || "",
    last_guest_message_preview: lastGuest.preview,
    last_guest_message_at: lastGuest.at,
    message_count: Array.isArray(session.messages) ? session.messages.length : 0,
  };
}

async function upsertIndex(env, session) {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const current = await readIndex(env);
    const next = current.data.sessions.filter((row) => row && row.session_id !== session.session_id);
    next.push(sessionSummary(session));
    next.sort(
      (a, b) =>
        Date.parse(b.last_guest_message_at || b.updated_at || "") -
        Date.parse(a.last_guest_message_at || a.updated_at || ""),
    );
    const body = JSON.stringify({ sessions: next.slice(0, MAX_SESSIONS) });
    const written = await r2PutCas(env, CHAT_INDEX_KEY, body, current.etag || undefined);
    if (written !== null) return true;
  }
  return false;
}

async function writeSession(env, session, etag) {
  const copy = { ...session };
  delete copy._etag;
  const body = JSON.stringify(copy);
  return r2PutCas(env, chatSessionKey(session.session_id), body, etag || undefined);
}

/**
 * Ghi một cặp user + assistant. Tạo phiên nếu chưa có.
 * Trả session đã lưu.
 */
export async function appendChatTurn(env, { sessionId, source, userText, assistantText, nowIso }) {
  if (!env || !env.MINT_MEDIA) return null;
  const id = normalizeSessionId(sessionId) || newSessionId();
  const at = nowIso || new Date().toISOString();
  const src = source === CHAT_SOURCE_ADMIN ? CHAT_SOURCE_ADMIN : CHAT_SOURCE_GUEST;
  for (let attempt = 0; attempt < 8; attempt += 1) {
    let session = await readChatSession(env, id);
    const etag = session && session._etag;
    if (!session) {
      session = {
        session_id: id,
        source: src,
        started_at: at,
        updated_at: at,
        first_message_preview: clipPreview(userText),
        webhook_sent: false,
        webhook_sent_at: null,
        webhook_claimed_at: null,
        messages: [],
      };
    }
    if (session.source === CHAT_SOURCE_ADMIN) session.source = CHAT_SOURCE_ADMIN;
    const messages = Array.isArray(session.messages) ? session.messages.slice() : [];
    messages.push({ id: newMessageId(), role: "user", text: String(userText || ""), at });
    messages.push({ id: newMessageId(), role: "assistant", text: String(assistantText || ""), at });
    session.messages = messages.slice(-MAX_MESSAGES);
    session.updated_at = at;
    if (!session.first_message_preview) session.first_message_preview = clipPreview(userText);
    const written = await writeSession(env, session, etag);
    if (written === null) continue;
    await upsertIndex(env, session);
    session._etag = written.etag || "";
    return session;
  }
  return null;
}

export async function listGuestChatSessions(env) {
  const { data } = await readIndex(env);
  return data.sessions
    .filter((row) => row && row.source !== CHAT_SOURCE_ADMIN)
    .map((row) => ({
      ...row,
      last_guest_message_preview: row.last_guest_message_preview || row.first_message_preview || "",
      last_guest_message_at: row.last_guest_message_at || row.updated_at || row.started_at,
    }))
    .sort(
      (a, b) =>
        Date.parse(b.last_guest_message_at || "") - Date.parse(a.last_guest_message_at || ""),
    );
}

export function messagesAfter(messages, after) {
  const rows = Array.isArray(messages) ? messages : [];
  const cursor = String(after || "").trim();
  if (!cursor) return rows;
  const byId = rows.findIndex((row) => row && row.id === cursor);
  if (byId >= 0) return rows.slice(byId + 1);
  const t = Date.parse(cursor);
  if (!Number.isNaN(t)) return rows.filter((row) => Date.parse(row && row.at) > t);
  return rows;
}

/** Chiếm quyền gửi webhook. true = caller được gửi. */
export async function claimChatWebhook(env, sessionId, nowMs) {
  const now = nowMs != null ? nowMs : Date.now();
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const session = await readChatSession(env, sessionId);
    if (!session) return { send: false, session: null };
    if (session.source === CHAT_SOURCE_ADMIN) return { send: false, session };
    if (session.webhook_sent) return { send: false, session };
    const claimed = Date.parse(session.webhook_claimed_at || "");
    if (!Number.isNaN(claimed) && now - claimed < CLAIM_TTL_MS) return { send: false, session };
    session.webhook_claimed_at = new Date(now).toISOString();
    const written = await writeSession(env, session, session._etag);
    if (written === null) continue;
    session._etag = written.etag || "";
    return { send: true, session };
  }
  return { send: false, session: null };
}

export async function markChatWebhookSent(env, sessionId, sentAt) {
  const at = sentAt || new Date().toISOString();
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const session = await readChatSession(env, sessionId);
    if (!session) return false;
    session.webhook_sent = true;
    session.webhook_sent_at = at;
    const written = await writeSession(env, session, session._etag);
    if (written !== null) return true;
  }
  return false;
}

export function historyFromSession(session) {
  const rows = session && Array.isArray(session.messages) ? session.messages : [];
  return rows
    .slice(-8)
    .map((item) => ({
      role: item && item.role === "user" ? "user" : "bot",
      text: String((item && item.text) || "").trim().slice(0, 500),
    }))
    .filter((item) => item.text);
}
