/**
 * Data API: GET public · PUT/DELETE admin (Bearer GitHub).
 */

import { KV, R2, EssayR2, contentTypeForName } from "./keys.js";
import { essayDeleteKeys, essayIdFromStorageKey, normalizeEssayId } from "./essay-cleanup.mjs";
import { discardDrafts, lastMaintenance, maintenanceStatus, runMaintenance, runMaintenancePhase } from "./maintenance.mjs";
import { counterKnown, reserveNumbers } from "./counters.mjs";
import {
  DEFAULT_GEMINI_MODEL,
  DEFAULT_GEMINI_MODEL_2,
  normalizeGeminiModel,
  optionalGeminiModel,
} from "./bot.js";
import { requireAdmin, isBotAdminLogin } from "./auth.js";
import { createDraftEnv } from "./draft-store.mjs";
import { filterIndexText, liveEssayIds, readHidden, setEssayHidden } from "./essay-hidden.mjs";
import { resetRunning, resetStatus, startBackup, startReset, startRestore, stepReset } from "./reset.mjs";
import { publishReady, publishStatus, publishStep, sectionKnown } from "./publish.mjs";
import { runBotTurn } from "./bot.js";
import { listGuestChatSessions, messagesAfter, readChatSession } from "./chat-store.mjs";

function json(data, status, extraHeaders) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...(extraHeaders || {}),
    },
  });
}

function text(body, status, extraHeaders, type) {
  return new Response(body == null ? "" : String(body), {
    status,
    headers: {
      "Content-Type": type || "text/plain; charset=utf-8",
      ...(extraHeaders || {}),
    },
  });
}

function notConfigured(cors) {
  return json({ error: "bindings_missing" }, 503, cors);
}

async function kvGet(env, key) {
  if (!env.MINT_DATA) return { missingBinding: true, value: null };
  return { missingBinding: false, value: await env.MINT_DATA.get(key) };
}

async function kvPut(env, key, value) {
  if (!env.MINT_DATA) return { missingBinding: true };
  await env.MINT_DATA.put(key, String(value ?? ""));
  return { missingBinding: false };
}

async function kvDelete(env, key) {
  if (!env.MINT_DATA) return { missingBinding: true };
  await env.MINT_DATA.delete(key);
  return { missingBinding: false };
}

const SITE_TEXT_COLORS = ["white", "black", "mint"];

function siteTextColor(value, fallback) {
  return SITE_TEXT_COLORS.includes(value) ? value : fallback;
}

function introInk(value) {
  return siteTextColor(value, "white");
}

function introEdge(value) {
  return value === "border" || value === "none" || value === "blur" ? value : "blur";
}

function introMediaFromStored(parsed) {
  const data = parsed && typeof parsed === "object" ? parsed : {};
  return {
    background: data.background === true,
    portrait: data.portrait === true,
    ink: introInk(data.ink),
    edge: introEdge(data.edge),
  };
}

async function r2Get(env, key) {
  if (!env.MINT_MEDIA) return { missingBinding: true, object: null };
  return { missingBinding: false, object: await env.MINT_MEDIA.get(key) };
}

async function r2Head(env, key) {
  if (!env.MINT_MEDIA) return { missingBinding: true, object: null };
  return { missingBinding: false, object: await env.MINT_MEDIA.head(key) };
}

function decodeBase64(contentBase64) {
  const clean = String(contentBase64 || "").replace(/\s/g, "");
  const bin = atob(clean);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

async function r2PutBytes(env, key, bytes, contentType) {
  if (!env.MINT_MEDIA) return { missingBinding: true };
  await env.MINT_MEDIA.put(key, bytes, {
    httpMetadata: { contentType: contentType || contentTypeForName(key) },
  });
  return { missingBinding: false };
}

/** Body ảnh: nhị phân (Content-Type image/*) hoặc JSON `{ contentBase64, contentType }` cũ. */
async function readMediaUpload(request, fallbackType) {
  const ct = String(request.headers.get("Content-Type") || "").toLowerCase();
  if (ct.includes("application/json")) {
    const body = await readJsonBody(request);
    if (!body || !body.contentBase64) return null;
    return {
      bytes: decodeBase64(body.contentBase64),
      contentType: body.contentType || fallbackType,
    };
  }
  const buf = await request.arrayBuffer();
  if (!buf || !buf.byteLength) return null;
  const type = ct.split(";")[0].trim();
  return {
    bytes: new Uint8Array(buf),
    contentType: type && type !== "application/octet-stream" ? type : fallbackType,
  };
}

async function r2PutText(env, key, value, contentType) {
  if (!env.MINT_MEDIA) return { missingBinding: true };
  await env.MINT_MEDIA.put(key, String(value ?? ""), {
    httpMetadata: { contentType: contentType || "text/plain; charset=utf-8" },
  });
  return { missingBinding: false };
}

async function r2GetText(env, key) {
  const { missingBinding, object } = await r2Get(env, key);
  if (missingBinding) return { missingBinding: true, value: null };
  if (!object) return { missingBinding: false, value: null };
  return { missingBinding: false, value: await object.text() };
}

/** Đọc list/meta: R2 trước (strong); miss → KV cũ (migrate). */
async function photoTextGet(env, r2Key, kvKey) {
  const r2 = await r2GetText(env, r2Key);
  if (r2.missingBinding) return r2;
  if (r2.value != null) return r2;
  const kv = await kvGet(env, kvKey);
  if (kv.missingBinding) return { missingBinding: false, value: null };
  if (kv.value != null) {
    /* Lần đọc đầu: copy KV → R2 để lần sau consistent. */
    await r2PutText(env, r2Key, kv.value, contentTypeForName(r2Key));
  }
  return { missingBinding: false, value: kv.value };
}

async function photoTextPut(env, r2Key, kvKey, body, contentType) {
  const r2 = await r2PutText(env, r2Key, body, contentType);
  if (r2.missingBinding) return r2;
  /* Dual-write KV (backup); lỗi KV không fail request. */
  try {
    await kvPut(env, kvKey, body);
  } catch (error) {
    /* ignore */
  }
  return { missingBinding: false };
}

async function listR2Keys(env, prefix) {
  if (!env.MINT_MEDIA) return { missingBinding: true, keys: [] };
  const keys = [];
  let cursor;
  do {
    const page = await env.MINT_MEDIA.list({ prefix, cursor, limit: 1000 });
    for (const obj of page.objects || []) keys.push(obj.key);
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  return { missingBinding: false, keys };
}

/** Xóa list/meta trên R2 và KV. KV còn thì lần đọc sau copy ngược lại R2. */
async function photoTextDelete(env, r2Key, kvKey) {
  const r2 = await r2Delete(env, r2Key);
  if (r2.missingBinding) return r2;
  try {
    await kvDelete(env, kvKey);
  } catch (error) {
    /* ignore */
  }
  return { missingBinding: false };
}

async function r2Delete(env, key) {
  if (!env.MINT_MEDIA) return { missingBinding: true };
  await env.MINT_MEDIA.delete(key);
  return { missingBinding: false };
}

async function readTextBody(request) {
  return await request.text();
}

async function ticketOk(env, ticket) {
  if (!env.MINT_DATA || !/^[\w-]{16,80}$/.test(String(ticket || ""))) return false;
  const raw = await env.MINT_DATA.get(`publish/tickets/${ticket}`);
  if (!raw) return false;
  try {
    const row = JSON.parse(raw);
    if (!row || !row.exp || row.exp < Date.now()) {
      await env.MINT_DATA.delete(`publish/tickets/${ticket}`);
      return false;
    }
    return true;
  } catch (error) {
    return false;
  }
}

async function draftReadAllowed(request, env) {
  const ticket = new URL(request.url).searchParams.get("ticket");
  if (ticket && (await ticketOk(env, ticket))) return true;
  const header = request.headers.get("Authorization") || "";
  if (!/^Bearer\s+\S+/i.test(header)) return false;
  const auth = await requireAdmin(request, env);
  return Boolean(auth.ok);
}

async function readJsonBody(request) {
  try {
    return await request.json();
  } catch (error) {
    return null;
  }
}

/**
 * @param {Request} request
 * @param {object} env
 * @param {Record<string, string>} cors
 * @param {string} path
 */
export async function handleApiRequest(request, env, cors, path, ctx) {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: cors });
  }

  const method = request.method;

  /* Reset đang chạy (khoá reset/state): mọi lệnh ghi khác trả 409 để không ghi xen vào lúc đang xóa.
     (Chỉnh bởi Grok Bot (Coder) — 16/12/2026, Reset) */
  const isWriteMethod = method === "PUT" || method === "POST" || method === "DELETE";
  if (isWriteMethod && !path.startsWith("/api/admin/reset") && path !== "/api/admin/backup" && path !== "/api/admin/restore" && path !== "/api/draft-ticket" && path !== "/api/chat/message" && (await resetRunning(env))) {
    return json({ error: "reset_running" }, 409, cors);
  }

  /* Chat khách: POST lưu phiên. GET admin đọc list/messages. Không có API admin gửi tin vào phiên khách. */
  if (path === "/api/chat/message" && method === "POST") {
    const body = await readJsonBody(request);
    const payload = await runBotTurn(request, env, ctx, {
      q: body && (body.q || body.message),
      h: body && body.h != null ? (typeof body.h === "string" ? body.h : JSON.stringify(body.h)) : "[]",
      now: body && body.now,
      session_id: body && body.session_id,
      persist: true,
    });
    return json(payload, 200, cors);
  }
  if (path === "/api/chat/sessions" && method === "GET") {
    const auth = await requireAdmin(request, env);
    if (!auth.ok) return json({ error: auth.error, login: auth.login }, auth.status, cors);
    const sessions = await listGuestChatSessions(env);
    return json({ sessions }, 200, cors);
  }
  const chatMessages = path.match(/^\/api\/chat\/sessions\/([A-Za-z0-9_-]{8,80})\/messages$/);
  if (chatMessages && method === "GET") {
    const auth = await requireAdmin(request, env);
    if (!auth.ok) return json({ error: auth.error, login: auth.login }, auth.status, cors);
    const session = await readChatSession(env, chatMessages[1]);
    if (!session || session.source === "admin_test") return json({ error: "not_found" }, 404, cors);
    const after = new URL(request.url).searchParams.get("after") || "";
    return json(
      {
        session_id: session.session_id,
        source: session.source,
        started_at: session.started_at,
        updated_at: session.updated_at,
        messages: messagesAfter(session.messages, after),
      },
      200,
      cors,
    );
  }

  /* Reset từng mục: chỉ admin full quyền (ADMIN_BOT_LOGIN). Env gốc, không bọc nháp.
     GET → trạng thái + lần reset gần nhất. POST { sections, backup, confirm: "RESET" } → bắt đầu.
     POST /step → làm tiếp tới khi done. (Chỉnh bởi Grok Bot (Coder) — 16/12/2026, Reset) */
  if (path === "/api/admin/reset" || path === "/api/admin/reset/step" || path === "/api/admin/backup" || path === "/api/admin/restore") {
    if (!env.MINT_DATA || !env.MINT_MEDIA) return notConfigured(cors);
    const auth = await requireAdmin(request, env);
    if (!auth.ok) return json({ error: auth.error, login: auth.login }, auth.status, cors);
    if (!isBotAdminLogin(env, auth.login)) return json({ error: "not_full_admin", login: auth.login }, 403, cors);
    if (path === "/api/admin/reset" && method === "GET") return json(await resetStatus(env), 200, cors);
    const startStatus = (result) => (result.error === "no_sections" ? 400 : result.error === "reset_running" || result.error === "drafts_exist" || result.error === "no_backup" || result.error === "section_empty" ? 409 : result.error ? 500 : 200);
    if (path === "/api/admin/reset" && method === "POST") {
      const body = await readJsonBody(request);
      if (!body || body.confirm !== "RESET") return json({ error: "confirm_required" }, 400, cors);
      const result = await startReset(env, { sections: body.sections, login: auth.login });
      return json(result, startStatus(result), cors);
    }
    /* Backup riêng: mỗi mục một bản ở backup/{mục}/, ghi tạm rồi mới thay. (Chỉnh bởi Grok Bot (Coder) — 16/12/2026, Danger zone) */
    if (path === "/api/admin/backup" && method === "POST") {
      const body = await readJsonBody(request);
      if (!body || body.confirm !== "BACKUP") return json({ error: "confirm_required" }, 400, cors);
      const result = await startBackup(env, { sections: body.sections, login: auth.login });
      return json(result, startStatus(result), cors);
    }
    /* Restore: ghi đè bản Khách của mục được chọn bằng bản sao lưu. (Chỉnh bởi Grok Bot (Coder) — 16/12/2026, Restore) */
    if (path === "/api/admin/restore" && method === "POST") {
      const body = await readJsonBody(request);
      if (!body || body.confirm !== "RESTORE") return json({ error: "confirm_required" }, 400, cors);
      const result = await startRestore(env, { sections: body.sections, login: auth.login });
      return json(result, startStatus(result), cors);
    }
    if (path === "/api/admin/reset/step" && method === "POST") {
      const result = await stepReset(env);
      const status = result.error === "no_reset" ? 409 : result.error ? 500 : 200;
      return json(result, status, cors);
    }
    return json({ error: "method_not_allowed" }, 405, cors);
  }

  if (path === "/api" || path === "/api/health") {
    if (method !== "GET") return json({ error: "method_not_allowed" }, 405, cors);
    const kvOk = Boolean(env.MINT_DATA);
    const r2Ok = Boolean(env.MINT_MEDIA);
    return json(
      {
        ok: kvOk && r2Ok,
        service: "mint-oauth-exchange",
        phase: 4,
        bindings: {
          MINT_DATA: kvOk ? "ok" : "missing",
          MINT_MEDIA: r2Ok ? "ok" : "missing",
        },
      },
      kvOk && r2Ok ? 200 : 503,
      cors
    );
  }

  if (path === "/api/draft-ticket" || path === "/api/publish") {
    const auth = await requireAdmin(request, env);
    if (!auth.ok) return json({ error: auth.error, login: auth.login }, auth.status, cors);
    if (path === "/api/draft-ticket" && method === "POST") {
      const ticket = crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
      await env.MINT_DATA.put(
        `publish/tickets/${ticket}`,
        JSON.stringify({ login: auth.login, exp: Date.now() + 2 * 60 * 60 * 1000 })
      );
      return json({ ticket, ttl: 7200 }, 200, cors);
    }
    if (path === "/api/publish" && method === "GET") {
      const query = new URL(request.url).searchParams;
      const section = query.get("section");
      const expectHash = query.get("expect");
      if (section && expectHash) {
        const ready = await publishReady(env, section, expectHash);
        const status = ready.error ? 400 : 200;
        return json(ready, status, cors);
      }
      const status = await publishStatus(env);
      /* Gợi ý sau Xuất bản: "Lần bảo trì gần nhất". (Chỉnh bởi Grok Bot (Coder) — 14/12/2026) */
      const lastMaint = await lastMaintenance(env);
      return json({ ...status, login: auth.login, lastMaintenance: lastMaint }, 200, cors);
    }
    if (path === "/api/publish" && method === "POST") {
      const body = await readJsonBody(request);
      const section = String((body && body.section) || "");
      if (!sectionKnown(section)) return json({ error: "unknown_section" }, 400, cors);
      if (section === "bot" && !isBotAdminLogin(env, auth.login)) {
        return json({ section, done: true, skipped: true }, 200, cors);
      }
      const step = await publishStep(env, section);
      if (step.error) return json(step, 400, cors);
      return json(step, 200, cors);
    }
    return json({ error: "method_not_allowed" }, 405, cors);
  }

  /* Bảo trì chạy tay (menu Bảo trì): chỉ bản Khách, env gốc (không bọc nháp).
     GET → còn nháp không + lần gần nhất. POST discard-drafts → bỏ mọi nháp (theo lô).
     POST run → 409 nếu còn nháp. (Chỉnh bởi Grok Bot (Coder) — 14/12/2026) */
  if (path === "/api/maintenance" || path.startsWith("/api/maintenance/")) {
    if (!env.MINT_DATA || !env.MINT_MEDIA) return notConfigured(cors);
    const auth = await requireAdmin(request, env);
    if (!auth.ok) return json({ error: auth.error, login: auth.login }, auth.status, cors);
    if (path === "/api/maintenance" && method === "GET") {
      return json(await maintenanceStatus(env), 200, cors);
    }
    if (path === "/api/maintenance/discard-drafts" && method === "POST") {
      return json(await discardDrafts(env), 200, cors);
    }
    if (path === "/api/maintenance/run" && method === "POST") {
      /* Có phase → chạy một bước; không có phase → chạy gộp như cũ. (Chỉnh bởi Grok Bot (Coder) — 16/12/2026, Bảo trì theo bước) */
      const body = await readJsonBody(request);
      const phase = body && typeof body === "object" && body.phase != null ? String(body.phase) : "";
      const result = phase ? await runMaintenancePhase(env, phase) : await runMaintenance(env);
      const status = result.error === "unknown_phase" ? 400 : result.error ? 409 : 200;
      return json(result, status, cors);
    }
    return json({ error: "method_not_allowed" }, 405, cors);
  }

  /* Bộ đếm chung (ảnh bài, khối chữ bài, ảnh hoạt động): giữ N số, không bao giờ cấp lại; chỉ đọc bộ đếm, không quét file.
     Khoá R2 counters/* nằm ngoài draft/ — bỏ nháp không lùi bộ đếm. (Chỉnh bởi Grok Bot (Coder) — 14/12/2026) */
  if (path === "/api/counters/reserve") {
    if (!env.MINT_DATA || !env.MINT_MEDIA) return notConfigured(cors);
    const auth = await requireAdmin(request, env);
    if (!auth.ok) return json({ error: auth.error, login: auth.login }, auth.status, cors);
    if (method !== "POST") return json({ error: "method_not_allowed" }, 405, cors);
    const body = await readJsonBody(request);
    const kind = String((body && body.kind) || "");
    if (!counterKnown(kind)) return json({ error: "unknown_counter" }, 400, cors);
    const result = await reserveNumbers(env, kind, body && body.count);
    return json(result, result.error ? 409 : 200, cors);
  }

  /* Ẩn / hiện bài viết: essays/_hidden.json chỉ ở R2 bản Khách, env gốc (không bọc nháp), có hiệu lực ngay.
     GET → { ids, published, corrupt } cho admin. POST { id, hidden } → ẩn hoặc hiện một bài đã xuất bản.
     (Chỉnh bởi Grok Bot (Coder) — 15/12/2026, ẩn/hiện bài viết) */
  if (path === "/api/essays/hidden") {
    if (!env.MINT_DATA || !env.MINT_MEDIA) return notConfigured(cors);
    const auth = await requireAdmin(request, env);
    if (!auth.ok) return json({ error: auth.error, login: auth.login }, auth.status, cors);
    if (method === "GET") {
      const hidden = await readHidden(env);
      const live = await liveEssayIds(env);
      return json({ ids: hidden.ids, corrupt: hidden.corrupt, published: live ? [...live] : null }, 200, cors);
    }
    if (method === "POST") {
      const body = await readJsonBody(request);
      if (!body || typeof body.hidden !== "boolean") return json({ error: "bad_request" }, 400, cors);
      const result = await setEssayHidden(env, body.id, body.hidden);
      if (result.error) return json(result, result.error === "bad_id" ? 400 : 409, cors);
      return json(result, 200, cors);
    }
    return json({ error: "method_not_allowed" }, 405, cors);
  }

  let writeAuth = null;
  /* —— Writes need admin —— */
  const isWrite = method === "PUT" || method === "POST" || method === "DELETE";
  if (isWrite) {
    writeAuth = await requireAdmin(request, env);
    if (!writeAuth.ok) return json({ error: writeAuth.error, login: writeAuth.login }, writeAuth.status, cors);
  }

  const readDraft = !isWrite && (method === "GET" || method === "HEAD") && (await draftReadAllowed(request, env));
  if ((isWrite && writeAuth && writeAuth.ok) || readDraft) env = createDraftEnv(env);

  /* GET/PUT news */
  if (path === "/api/news") {
    if (method === "GET") {
      const { missingBinding, value } = await kvGet(env, KV.news);
      if (missingBinding) return notConfigured(cors);
      if (value == null) return json({ error: "not_found" }, 404, cors);
      return text(value, 200, cors, "application/json; charset=utf-8");
    }
    if (method === "PUT") {
      const body = await readTextBody(request);
      const { missingBinding } = await kvPut(env, KV.news, body);
      if (missingBinding) return notConfigured(cors);
      return json({ ok: true, key: KV.news }, 200, cors);
    }
  }

  if (path === "/api/schedule") {
    if (method === "GET") {
      const { missingBinding, value } = await kvGet(env, KV.schedule);
      if (missingBinding) return notConfigured(cors);
      if (value == null) return text("", 404, cors);
      return text(value, 200, cors, "text/csv; charset=utf-8");
    }
    if (method === "PUT") {
      const body = await readTextBody(request);
      const { missingBinding } = await kvPut(env, KV.schedule, body);
      if (missingBinding) return notConfigured(cors);
      return json({ ok: true, key: KV.schedule }, 200, cors);
    }
  }

  if (path === "/api/bot/prompt") {
    if (method === "GET") {
      const { missingBinding, value } = await kvGet(env, KV.botPrompt);
      if (missingBinding) return notConfigured(cors);
      if (value == null) return text("", 404, cors);
      return text(value, 200, cors, "text/plain; charset=utf-8");
    }
    if (method === "PUT") {
      if (!isBotAdminLogin(env, writeAuth && writeAuth.login)) {
        return json({ error: "not_bot_admin", login: writeAuth && writeAuth.login }, 403, cors);
      }
      const body = await readTextBody(request);
      const { missingBinding } = await kvPut(env, KV.botPrompt, body);
      if (missingBinding) return notConfigured(cors);
      return json({ ok: true, key: KV.botPrompt }, 200, cors);
    }
  }

  if (path === "/api/bot/model") {
    if (method === "GET") {
      const { missingBinding, value } = await kvGet(env, KV.botModel);
      if (missingBinding) return notConfigured(cors);
      const model = normalizeGeminiModel(value) || DEFAULT_GEMINI_MODEL;
      return text(model, 200, cors, "text/plain; charset=utf-8");
    }
    if (method === "PUT") {
      if (!isBotAdminLogin(env, writeAuth && writeAuth.login)) {
        return json({ error: "not_bot_admin", login: writeAuth && writeAuth.login }, 403, cors);
      }
      const model = normalizeGeminiModel(await readTextBody(request));
      if (!model) return json({ error: "invalid_model" }, 400, cors);
      const { missingBinding } = await kvPut(env, KV.botModel, model);
      if (missingBinding) return notConfigured(cors);
      return json({ ok: true, key: KV.botModel, model }, 200, cors);
    }
  }

  if (path === "/api/bot/model2") {
    if (method === "GET") {
      const { missingBinding, value } = await kvGet(env, KV.botModel2);
      if (missingBinding) return notConfigured(cors);
      if (value == null) return text(DEFAULT_GEMINI_MODEL_2, 200, cors, "text/plain; charset=utf-8");
      return text(optionalGeminiModel(value), 200, cors, "text/plain; charset=utf-8");
    }
    if (method === "PUT") {
      if (!isBotAdminLogin(env, writeAuth && writeAuth.login)) {
        return json({ error: "not_bot_admin", login: writeAuth && writeAuth.login }, 403, cors);
      }
      const raw = String(await readTextBody(request) || "").trim();
      const model = raw ? optionalGeminiModel(raw) : "";
      if (raw && !model) return json({ error: "invalid_model" }, 400, cors);
      const { missingBinding } = await kvPut(env, KV.botModel2, model);
      if (missingBinding) return notConfigured(cors);
      return json({ ok: true, key: KV.botModel2, model }, 200, cors);
    }
  }

  if (path === "/api/intro") {
    if (method === "PUT") {
      const body = await readJsonBody(request);
      if (!body || typeof body !== "object") {
        return json({ error: "invalid_json" }, 400, cors);
      }
      if (body.about != null) {
        const r = await kvPut(env, KV.introAbout, body.about);
        if (r.missingBinding) return notConfigured(cors);
      }
      if (body.message != null) {
        const r = await kvPut(env, KV.introMessage, body.message);
        if (r.missingBinding) return notConfigured(cors);
      }
      if (body.active != null) {
        const r = await kvPut(env, KV.introActive, body.active);
        if (r.missingBinding) return notConfigured(cors);
      }
      return json({ ok: true }, 200, cors);
    }
  }

  if (path === "/api/intro/media") {
    const key = KV.introMedia;
    if (method === "GET") {
      const { missingBinding, value } = await kvGet(env, key);
      if (missingBinding) return notConfigured(cors);
      if (value == null) return json({ error: "not_found" }, 404, cors);
      try {
        const parsed = JSON.parse(value);
        return json(introMediaFromStored(parsed), 200, cors);
      } catch (error) {
        return json({ background: false, portrait: true, ink: "white", edge: "blur" }, 200, cors);
      }
    }
    if (method === "PUT") {
      const body = await readJsonBody(request);
      let prevInk = "white";
      let prevEdge = "blur";
      const prev = await kvGet(env, key);
      if (!prev.missingBinding && prev.value != null) {
        try {
          const prevData = JSON.parse(prev.value);
          prevInk = introInk(prevData.ink);
          prevEdge = introEdge(prevData.edge);
        } catch (error) {
          prevInk = "white";
          prevEdge = "blur";
        }
      }
      const next = {
        background: Boolean(body && body.background === true),
        portrait: Boolean(body && body.portrait === true),
        ink: body && body.ink != null ? introInk(body.ink) : prevInk,
        edge: body && body.edge != null ? introEdge(body.edge) : prevEdge,
      };
      const { missingBinding } = await kvPut(env, key, JSON.stringify(next));
      if (missingBinding) return notConfigured(cors);
      return json({ ok: true, key, media: next }, 200, cors);
    }
  }

  if (path === "/api/intro/active" || path === "/api/intro/about" || path === "/api/intro/message") {
    const key =
      path.endsWith("/active")
        ? KV.introActive
        : path.endsWith("/about")
          ? KV.introAbout
          : KV.introMessage;
    if (method === "GET") {
      const { missingBinding, value } = await kvGet(env, key);
      if (missingBinding) return notConfigured(cors);
      if (value == null) return text("", 404, cors);
      return text(value, 200, cors);
    }
    if (method === "PUT") {
      const body = await readTextBody(request);
      const { missingBinding } = await kvPut(env, key, body);
      if (missingBinding) return notConfigured(cors);
      return json({ ok: true, key }, 200, cors);
    }
  }

  if (path === "/api/photo/years" || path === "/api/activity/years") {
    if (method === "GET") {
      const { missingBinding, value } = await photoTextGet(
        env,
        R2.photoYears,
        KV.photoYears
      );
      if (missingBinding) return notConfigured(cors);
      if (value == null) return text("", 404, cors);
      return text(value, 200, cors);
    }
    if (method === "PUT") {
      const body = await readTextBody(request);
      const { missingBinding } = await photoTextPut(
        env,
        R2.photoYears,
        KV.photoYears,
        body
      );
      if (missingBinding) return notConfigured(cors);
      return json({ ok: true }, 200, cors);
    }
  }

  const yearList = path.match(/^\/api\/(?:photo|activity)\/(\d{4})\/list$/);
  if (yearList) {
    const year = yearList[1];
    if (method === "GET") {
      const { missingBinding, value } = await photoTextGet(
        env,
        R2.photoYearList(year),
        KV.photoYearList(year)
      );
      if (missingBinding) return notConfigured(cors);
      if (value == null) return text("", 404, cors);
      return text(value, 200, cors);
    }
    if (method === "PUT") {
      const body = await readTextBody(request);
      const { missingBinding } = await photoTextPut(
        env,
        R2.photoYearList(year),
        KV.photoYearList(year),
        body
      );
      if (missingBinding) return notConfigured(cors);
      return json({ ok: true }, 200, cors);
    }
    if (method === "DELETE") {
      /* Nháp: ghi list rỗng thay vì xoá. Xoá key nháp thì lần đọc sau rơi về list khách
         (ảnh đã gỡ sống lại khi up thêm ảnh cùng năm). Bản khách: xoá thật. */
      const { missingBinding } = env.__draft
        ? await photoTextPut(env, R2.photoYearList(year), KV.photoYearList(year), "")
        : await photoTextDelete(env, R2.photoYearList(year), KV.photoYearList(year));
      if (missingBinding) return notConfigured(cors);
      return json({ ok: true }, 200, cors);
    }
  }

  const actMedia = path.match(/^\/api\/media\/(?:photo|activity)\/(\d{4})\/([^/]+)$/);
  if (actMedia) {
    const year = actMedia[1];
    const name = decodeURIComponent(actMedia[2]);
    const key = R2.photoFile(year, name);
    if (method === "HEAD") {
      const { missingBinding, object } = await r2Head(env, key);
      if (missingBinding) return notConfigured(cors);
      if (!object) return new Response(null, { status: 404, headers: cors });
      return new Response(null, {
        status: 200,
        headers: {
          ...cors,
          "Content-Type": object.httpMetadata?.contentType || contentTypeForName(name),
          "Content-Length": String(object.size || 0),
          "Cache-Control": "public, max-age=60",
        },
      });
    }
    if (method === "GET") {
      const { missingBinding, object } = await r2Get(env, key);
      if (missingBinding) return notConfigured(cors);
      if (!object) return json({ error: "not_found", key }, 404, cors);
      return new Response(object.body, {
        status: 200,
        headers: {
          ...cors,
          "Content-Type": object.httpMetadata?.contentType || contentTypeForName(name),
          "Cache-Control": "public, max-age=60",
        },
      });
    }
    if (method === "PUT") {
      const upload = await readMediaUpload(request, contentTypeForName(name));
      if (!upload) {
        return json({ error: "missing_contentBase64" }, 400, cors);
      }
      const { missingBinding } = await r2PutBytes(env, key, upload.bytes, upload.contentType);
      if (missingBinding) return notConfigured(cors);
      return json({ ok: true, key }, 200, cors);
    }
    if (method === "DELETE") {
      const { missingBinding } = await r2Delete(env, key);
      if (missingBinding) return notConfigured(cors);
      return json({ ok: true, key }, 200, cors);
    }
  }

  if (path === "/api/essays/index") {
    if (method === "GET") {
      const { missingBinding, value } = await photoTextGet(
        env,
        EssayR2.index,
        KV.essaysIndex
      );
      if (missingBinding) return notConfigured(cors);
      if (value == null) return json({ error: "not_found" }, 404, cors);
      /* Khách (không phiên admin, không vé nháp): bỏ bài ẩn khỏi index. */
      if (!readDraft) {
        const hidden = await readHidden(env);
        return text(filterIndexText(value, hidden.ids), 200, cors, "application/json; charset=utf-8");
      }
      return text(value, 200, cors, "application/json; charset=utf-8");
    }
    if (method === "PUT") {
      const body = await readTextBody(request);
      const { missingBinding } = await photoTextPut(
        env,
        EssayR2.index,
        KV.essaysIndex,
        body,
        "application/json; charset=utf-8"
      );
      if (missingBinding) return notConfigured(cors);
      return json({ ok: true }, 200, cors);
    }
  }

  const essayMeta = path.match(/^\/api\/essays\/(\d{3,})\/meta$/);
  if (essayMeta) {
    const id = essayMeta[1];
    if (method === "GET") {
      /* Khách mở bài ẩn → như không có bài. */
      if (!readDraft) {
        const hidden = await readHidden(env);
        if (hidden.ids.includes(String(id).padStart(3, "0"))) return json({ error: "not_found" }, 404, cors);
      }
      const { missingBinding, value } = await photoTextGet(
        env,
        EssayR2.meta(id),
        `essays/${id}/meta`
      );
      if (missingBinding) return notConfigured(cors);
      if (value == null) return json({ error: "not_found" }, 404, cors);
      return text(value, 200, cors, "application/json; charset=utf-8");
    }
    if (method === "PUT") {
      const body = await readTextBody(request);
      const { missingBinding } = await photoTextPut(
        env,
        EssayR2.meta(id),
        `essays/${id}/meta`,
        body,
        "application/json; charset=utf-8"
      );
      if (missingBinding) return notConfigured(cors);
      return json({ ok: true }, 200, cors);
    }
  }

  /* Xóa nhiều bài một lần (Nháp): ghi index không còn các id TRƯỚC, rồi mới xóa thư mục bài.
     Lỗi giữa chừng chỉ để lại file mồ côi, Xuất bản hoặc Bảo trì dọn. (Chỉnh bởi Grok Bot (Coder) — 16/12/2026) */
  if (path === "/api/essays/delete" && method === "POST") {
    const body = await readJsonBody(request);
    const ids = [...new Set((body && Array.isArray(body.ids) ? body.ids : []).map(normalizeEssayId).filter(Boolean))];
    if (!ids.length) return json({ error: "no_ids" }, 400, cors);
    const current = await photoTextGet(env, EssayR2.index, KV.essaysIndex);
    if (current.missingBinding) return notConfigured(cors);
    let index = { nextId: 1, ids: [] };
    if (current.value != null && String(current.value).trim()) {
      try {
        index = JSON.parse(current.value);
      } catch (error) {
        return json({ error: "index_broken" }, 409, cors);
      }
      if (!index || typeof index !== "object" || !Array.isArray(index.ids)) return json({ error: "index_broken" }, 409, cors);
    }
    const drop = new Set(ids);
    index.ids = index.ids.filter((raw) => !drop.has(normalizeEssayId(raw)));
    await photoTextPut(env, EssayR2.index, KV.essaysIndex, JSON.stringify(index, null, 2) + "\n", "application/json; charset=utf-8");
    for (const id of ids) {
      const listed = await listR2Keys(env, "essays/" + id + "/");
      const plan = essayDeleteKeys(id, listed.keys.filter((key) => essayIdFromStorageKey(key) === id));
      for (const key of plan.r2) await r2Delete(env, key);
      for (const key of plan.kv) {
        try {
          await kvDelete(env, key);
        } catch (error) {
          /* ignore */
        }
      }
    }
    return json({ ok: true, ids, index }, 200, cors);
  }

  const essayDelete = path.match(/^\/api\/essays\/(\d{3,})$/);
  if (essayDelete && method === "DELETE") {
    const id = essayDelete[1];
    const listed = await listR2Keys(env, `essays/${id}/`);
    if (listed.missingBinding) return notConfigured(cors);
    const plan = essayDeleteKeys(id, listed.keys);
    for (const key of plan.r2) await r2Delete(env, key);
    for (const key of plan.kv) {
      try {
        await kvDelete(env, key);
      } catch (error) {
        /* ignore */
      }
    }
    return json({ ok: true, id }, 200, cors);
  }

  const essayMedia = path.match(/^\/api\/media\/essay\/(\d{3,})\/([^/]+)$/);
  if (essayMedia) {
    const id = essayMedia[1];
    const name = decodeURIComponent(essayMedia[2]);
    const key = EssayR2.part(id, name);
    if (method === "HEAD") {
      const { missingBinding, object } = await r2Head(env, key);
      if (missingBinding) return notConfigured(cors);
      if (!object) return new Response(null, { status: 404, headers: cors });
      return new Response(null, {
        status: 200,
        headers: {
          ...cors,
          "Content-Type": object.httpMetadata?.contentType || contentTypeForName(name),
          "Content-Length": String(object.size || 0),
          "Cache-Control": "public, max-age=60",
        },
      });
    }
    if (method === "GET") {
      const { missingBinding, object } = await r2Get(env, key);
      if (missingBinding) return notConfigured(cors);
      if (!object) return json({ error: "not_found", key }, 404, cors);
      return new Response(object.body, {
        status: 200,
        headers: {
          ...cors,
          "Content-Type": object.httpMetadata?.contentType || contentTypeForName(name),
          "Cache-Control": "public, max-age=60",
        },
      });
    }
    if (method === "PUT") {
      const upload = await readMediaUpload(request, contentTypeForName(name));
      if (!upload) {
        return json({ error: "missing_contentBase64" }, 400, cors);
      }
      const { missingBinding } = await r2PutBytes(env, key, upload.bytes, upload.contentType);
      if (missingBinding) return notConfigured(cors);
      return json({ ok: true, key }, 200, cors);
    }
    if (method === "DELETE") {
      const { missingBinding } = await r2Delete(env, key);
      if (missingBinding) return notConfigured(cors);
      return json({ ok: true, key }, 200, cors);
    }
  }

  const heroSlot = path.match(/^\/api\/media\/hero\/(landscape|portrait)$/);
  if (path === "/api/media/hero" || heroSlot) {
    const key = heroSlot
      ? heroSlot[1] === "portrait"
        ? R2.heroPortrait
        : R2.heroLandscape
      : R2.heroImage;
    if (method === "HEAD") {
      const { missingBinding, object } = await r2Head(env, key);
      if (missingBinding) return notConfigured(cors);
      if (!object) return new Response(null, { status: 404, headers: cors });
      return new Response(null, {
        status: 200,
        headers: {
          ...cors,
          "Content-Type": object.httpMetadata?.contentType || contentTypeForName(key),
          "Content-Length": String(object.size || 0),
          "Cache-Control": "public, max-age=60",
        },
      });
    }
    if (method === "GET") {
      const { missingBinding, object } = await r2Get(env, key);
      if (missingBinding) return notConfigured(cors);
      if (!object) return json({ error: "not_found", key }, 404, cors);
      return new Response(object.body, {
        status: 200,
        headers: {
          ...cors,
          "Content-Type": object.httpMetadata?.contentType || contentTypeForName(key),
          "Cache-Control": "public, max-age=60",
        },
      });
    }
    if (method === "PUT") {
      const upload = await readMediaUpload(request, contentTypeForName(key));
      if (!upload) {
        return json({ error: "missing_contentBase64" }, 400, cors);
      }
      const { missingBinding } = await r2PutBytes(env, key, upload.bytes, upload.contentType);
      if (missingBinding) return notConfigured(cors);
      return json({ ok: true, key }, 200, cors);
    }
  }

  const SITE_APPEARANCE_DEFAULT = {
    logo: "white",
    nav: "white",
    slogan: "white",
  };

  function normalizeSiteAppearance(raw) {
    const o = raw && typeof raw === "object" ? raw : {};
    return {
      logo: siteTextColor(o.logo, SITE_APPEARANCE_DEFAULT.logo),
      nav: siteTextColor(o.nav, SITE_APPEARANCE_DEFAULT.nav),
      slogan: siteTextColor(o.slogan, SITE_APPEARANCE_DEFAULT.slogan),
    };
  }

  if (path === "/api/site/appearance") {
    const key = KV.siteAppearance;
    if (method === "GET") {
      const { missingBinding, value } = await kvGet(env, key);
      if (missingBinding) return notConfigured(cors);
      if (value == null) {
        return text(JSON.stringify(SITE_APPEARANCE_DEFAULT), 200, cors, "application/json; charset=utf-8");
      }
      try {
        const parsed = normalizeSiteAppearance(JSON.parse(value));
        return text(JSON.stringify(parsed), 200, cors, "application/json; charset=utf-8");
      } catch (error) {
        return text(JSON.stringify(SITE_APPEARANCE_DEFAULT), 200, cors, "application/json; charset=utf-8");
      }
    }
    if (method === "PUT") {
      const body = await readJsonBody(request);
      const next = normalizeSiteAppearance(body);
      const { missingBinding } = await kvPut(env, key, JSON.stringify(next));
      if (missingBinding) return notConfigured(cors);
      return json({ ok: true, key, appearance: next }, 200, cors);
    }
  }

  const introMedia = path.match(/^\/api\/media\/intro\/([^/]+)$/);
  if (introMedia) {
    const name = decodeURIComponent(introMedia[1]);
    const key = R2.introFile(name);
    if (method === "HEAD") {
      const { missingBinding, object } = await r2Head(env, key);
      if (missingBinding) return notConfigured(cors);
      if (!object) return new Response(null, { status: 404, headers: cors });
      return new Response(null, {
        status: 200,
        headers: {
          ...cors,
          "Content-Type": object.httpMetadata?.contentType || contentTypeForName(name),
          "Content-Length": String(object.size || 0),
          "Cache-Control": "public, max-age=60",
        },
      });
    }
    if (method === "GET") {
      const { missingBinding, object } = await r2Get(env, key);
      if (missingBinding) return notConfigured(cors);
      if (!object) return json({ error: "not_found", key }, 404, cors);
      return new Response(object.body, {
        status: 200,
        headers: {
          ...cors,
          "Content-Type": object.httpMetadata?.contentType || contentTypeForName(name),
          "Cache-Control": "public, max-age=60",
        },
      });
    }
    if (method === "PUT") {
      const upload = await readMediaUpload(request, contentTypeForName(name));
      if (!upload) {
        return json({ error: "missing_contentBase64" }, 400, cors);
      }
      const { missingBinding } = await r2PutBytes(env, key, upload.bytes, upload.contentType);
      if (missingBinding) return notConfigured(cors);
      return json({ ok: true, key }, 200, cors);
    }
  }

  return json({ error: "not_found", path, method }, 404, cors);
}
