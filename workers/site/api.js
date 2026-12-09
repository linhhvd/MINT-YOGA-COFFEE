/**
 * Data API: GET public · PUT/DELETE admin (Bearer GitHub).
 */

import { KV, R2, EssayR2, contentTypeForName } from "./keys.js";
import { essayDeleteKeys, orphanEssayStorageKeys } from "./essay-cleanup.mjs";
import {
  DEFAULT_GEMINI_MODEL,
  DEFAULT_GEMINI_MODEL_2,
  normalizeGeminiModel,
  optionalGeminiModel,
} from "./bot.js";
import { requireAdmin, isBotAdminLogin } from "./auth.js";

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

const PHOTO_MEDIA_NAME = /\.(webp|jpe?g|png|gif|mp4)$/i;
const PHOTO_YEARS_REPAIRED = "activity/repaired-empty-years-v1";

async function listKvKeys(env, prefix) {
  if (!env.MINT_DATA) return { missingBinding: true, keys: [] };
  const keys = [];
  let cursor;
  do {
    const page = await env.MINT_DATA.list({ prefix, cursor, limit: 1000 });
    for (const row of page.keys || []) {
      if (row && row.name) keys.push(row.name);
    }
    cursor = page.list_complete === false ? page.cursor : undefined;
  } while (cursor);
  return { missingBinding: false, keys };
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

/**
 * Một lần: năm không còn file ảnh thì gỡ list, meta và tên năm.
 * Năm còn file nhưng list trống thì viết lại list từ file, không xóa ảnh.
 */
async function repairEmptyPhotoYears(env) {
  const flag = await kvGet(env, PHOTO_YEARS_REPAIRED);
  if (flag.missingBinding || flag.value) return;
  const listed = await listR2Keys(env, "activity/");
  if (listed.missingBinding) return;
  const mediaByYear = new Map();
  for (const key of listed.keys) {
    const match = key.match(/^activity\/(\d{4})\/(.+)$/);
    if (!match || !PHOTO_MEDIA_NAME.test(match[2])) continue;
    if (!mediaByYear.has(match[1])) mediaByYear.set(match[1], []);
    mediaByYear.get(match[1]).push(match[2]);
  }
  const yearsGet = await photoTextGet(env, R2.photoYears, KV.photoYears);
  if (yearsGet.missingBinding) return;
  const named = String(yearsGet.value || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((year) => /^\d{4}$/.test(year));
  const allYears = new Set([...named, ...mediaByYear.keys()]);
  const kept = [...allYears].sort((a, b) => Number(b) - Number(a));
  const stay = [];
  for (const year of kept) {
    const names = [...(mediaByYear.get(year) || [])].sort();
    if (!names.length) {
      await photoTextDelete(env, R2.photoYearList(year), KV.photoYearList(year));
      await photoTextDelete(env, R2.photoYearMeta(year), KV.photoYearMeta(year));
      continue;
    }
    stay.push(year);
    const listText = `${names.join("\n")}\n`;
    const current = await photoTextGet(env, R2.photoYearList(year), KV.photoYearList(year));
    const currentNames = String(current.value || "")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    const same =
      currentNames.length === names.length && currentNames.every((name, index) => name === names[index]);
    if (!same) {
      await photoTextPut(env, R2.photoYearList(year), KV.photoYearList(year), listText);
    }
    const metaRaw = await photoTextGet(env, R2.photoYearMeta(year), KV.photoYearMeta(year));
    let nextId = 1;
    try {
      const parsed = JSON.parse(metaRaw.value || "");
      if (parsed && Number.isFinite(parsed.nextId) && parsed.nextId >= 1) nextId = Math.floor(parsed.nextId);
    } catch (error) {
      nextId = 1;
    }
    const maxId = names.reduce((max, name) => {
      const id = parseInt((String(name).match(/^(\d+)/) || [])[1] || "0", 10);
      return Math.max(max, id);
    }, 0);
    const want = Math.max(nextId, maxId + 1);
    if (metaRaw.value == null || want !== nextId) {
      await photoTextPut(
        env,
        R2.photoYearMeta(year),
        KV.photoYearMeta(year),
        `${JSON.stringify({ nextId: want }, null, 2)}\n`,
        "application/json; charset=utf-8"
      );
    }
  }
  const yearsText = stay.length ? `${stay.join("\n")}\n` : "";
  if (String(yearsGet.value || "") !== yearsText) {
    await photoTextPut(env, R2.photoYears, KV.photoYears, yearsText);
  }
  await kvPut(env, PHOTO_YEARS_REPAIRED, "1");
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

const ESSAYS_ORPHANS_REPAIRED = "essays/repaired-orphans-v1";

/**
 * Một lần: bài không còn trong index thì gỡ file R2 và meta KV.
 * Code xóa cũ chỉ xóa `parts` và meta R2, nên meta KV và file ngoài `parts` còn sót.
 */
async function repairOrphanEssays(env) {
  const flag = await kvGet(env, ESSAYS_ORPHANS_REPAIRED);
  if (flag.missingBinding || flag.value) return;
  const index = await photoTextGet(env, EssayR2.index, KV.essaysIndex);
  if (index.missingBinding || index.value == null) return;
  const r2 = await listR2Keys(env, "essays/");
  if (r2.missingBinding) return;
  const kv = await listKvKeys(env, "essays/");
  if (kv.missingBinding) return;
  const dropR2 = orphanEssayStorageKeys(index.value, r2.keys);
  const dropKv = orphanEssayStorageKeys(index.value, kv.keys);
  if (!dropR2 || !dropKv) return;
  for (const key of dropR2) await r2Delete(env, key);
  for (const key of dropKv) await kvDelete(env, key);
  await kvPut(env, ESSAYS_ORPHANS_REPAIRED, "1");
}

async function readTextBody(request) {
  return await request.text();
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
export async function handleApiRequest(request, env, cors, path) {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: cors });
  }

  const method = request.method;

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

  let writeAuth = null;
  /* —— Writes need admin —— */
  const isWrite = method === "PUT" || method === "POST" || method === "DELETE";
  if (isWrite) {
    writeAuth = await requireAdmin(request, env);
    if (!writeAuth.ok) return json({ error: writeAuth.error, login: writeAuth.login }, writeAuth.status, cors);
  }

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
      try {
        await repairEmptyPhotoYears(env);
      } catch (error) {
        /* Danh sách năm vẫn đọc được nếu dọn lỗi. */
      }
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
      const { missingBinding } = await photoTextDelete(
        env,
        R2.photoYearList(year),
        KV.photoYearList(year)
      );
      if (missingBinding) return notConfigured(cors);
      return json({ ok: true }, 200, cors);
    }
  }

  const yearMeta = path.match(/^\/api\/(?:photo|activity)\/(\d{4})\/meta$/);
  if (yearMeta) {
    const year = yearMeta[1];
    if (method === "GET") {
      const { missingBinding, value } = await photoTextGet(
        env,
        R2.photoYearMeta(year),
        KV.photoYearMeta(year)
      );
      if (missingBinding) return notConfigured(cors);
      if (value == null) return json({ error: "not_found" }, 404, cors);
      return text(value, 200, cors, "application/json; charset=utf-8");
    }
    if (method === "PUT") {
      const body = await readTextBody(request);
      const { missingBinding } = await photoTextPut(
        env,
        R2.photoYearMeta(year),
        KV.photoYearMeta(year),
        body,
        "application/json; charset=utf-8"
      );
      if (missingBinding) return notConfigured(cors);
      return json({ ok: true }, 200, cors);
    }
    if (method === "DELETE") {
      const { missingBinding } = await photoTextDelete(
        env,
        R2.photoYearMeta(year),
        KV.photoYearMeta(year)
      );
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
      try {
        await repairOrphanEssays(env);
      } catch (error) {
        /* Index vẫn đọc được nếu dọn lỗi. */
      }
      const { missingBinding, value } = await photoTextGet(
        env,
        EssayR2.index,
        KV.essaysIndex
      );
      if (missingBinding) return notConfigured(cors);
      if (value == null) return json({ error: "not_found" }, 404, cors);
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
