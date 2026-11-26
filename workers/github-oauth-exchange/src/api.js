/**
 * Public data API — đọc KV / R2.
 * Phase 2: GET only. Phase 4+: PUT/POST admin.
 */

import { KV, R2, contentTypeForName } from "./keys.js";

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
  const value = await env.MINT_DATA.get(key);
  return { missingBinding: false, value };
}

async function r2Get(env, key) {
  if (!env.MINT_MEDIA) return { missingBinding: true, object: null };
  const object = await env.MINT_MEDIA.get(key);
  return { missingBinding: false, object };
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

  if (path === "/api" || path === "/api/health") {
    if (request.method !== "GET") {
      return json({ error: "method_not_allowed" }, 405, cors);
    }
    const kvOk = Boolean(env.MINT_DATA && typeof env.MINT_DATA.get === "function");
    const r2Ok = Boolean(env.MINT_MEDIA && typeof env.MINT_MEDIA.get === "function");
    let kvProbe = null;
    let r2Probe = null;
    if (kvOk) {
      try {
        await env.MINT_DATA.get("__health__");
        kvProbe = "ok";
      } catch (error) {
        kvProbe = String((error && error.message) || "error");
      }
    }
    if (r2Ok) {
      try {
        await env.MINT_MEDIA.head("__health__");
        r2Probe = "ok";
      } catch (error) {
        r2Probe = "ok";
      }
    }
    return json(
      {
        ok: kvOk && r2Ok,
        service: "mint-oauth-exchange",
        phase: 2,
        bindings: {
          MINT_DATA: kvOk ? kvProbe || "ok" : "missing",
          MINT_MEDIA: r2Ok ? r2Probe || "ok" : "missing",
        },
        routes: [
          "/api/health",
          "/api/news",
          "/api/schedule",
          "/api/intro/active",
          "/api/intro/about",
          "/api/intro/message",
          "/api/activity/years",
          "/api/activity/:year/list",
          "/api/activity/:year/meta",
          "/api/media/activity/:year/:file",
          "/api/media/intro/:file",
        ],
      },
      kvOk && r2Ok ? 200 : 503,
      cors
    );
  }

  if (request.method !== "GET") {
    return json({ error: "method_not_allowed" }, 405, cors);
  }

  /* —— Text / JSON from KV —— */
  if (path === "/api/news") {
    const { missingBinding, value } = await kvGet(env, KV.news);
    if (missingBinding) return notConfigured(cors);
    if (value == null) return json({ error: "not_found" }, 404, cors);
    return text(value, 200, cors, "application/json; charset=utf-8");
  }

  if (path === "/api/schedule") {
    const { missingBinding, value } = await kvGet(env, KV.schedule);
    if (missingBinding) return notConfigured(cors);
    if (value == null) return text("", 404, cors);
    return text(value, 200, cors, "text/csv; charset=utf-8");
  }

  if (path === "/api/intro/active") {
    const { missingBinding, value } = await kvGet(env, KV.introActive);
    if (missingBinding) return notConfigured(cors);
    if (value == null) return text("", 404, cors);
    return text(value, 200, cors);
  }

  if (path === "/api/intro/about") {
    const { missingBinding, value } = await kvGet(env, KV.introAbout);
    if (missingBinding) return notConfigured(cors);
    if (value == null) return text("", 404, cors);
    return text(value, 200, cors);
  }

  if (path === "/api/intro/message") {
    const { missingBinding, value } = await kvGet(env, KV.introMessage);
    if (missingBinding) return notConfigured(cors);
    if (value == null) return text("", 404, cors);
    return text(value, 200, cors);
  }

  if (path === "/api/activity/years") {
    const { missingBinding, value } = await kvGet(env, KV.activityYears);
    if (missingBinding) return notConfigured(cors);
    if (value == null) return text("", 404, cors);
    return text(value, 200, cors);
  }

  const yearList = path.match(/^\/api\/activity\/(\d{4})\/list$/);
  if (yearList) {
    const year = yearList[1];
    const { missingBinding, value } = await kvGet(env, KV.activityYearList(year));
    if (missingBinding) return notConfigured(cors);
    if (value == null) return text("", 404, cors);
    return text(value, 200, cors);
  }

  const yearMeta = path.match(/^\/api\/activity\/(\d{4})\/meta$/);
  if (yearMeta) {
    const year = yearMeta[1];
    const { missingBinding, value } = await kvGet(env, KV.activityYearMeta(year));
    if (missingBinding) return notConfigured(cors);
    if (value == null) return json({ error: "not_found" }, 404, cors);
    return text(value, 200, cors, "application/json; charset=utf-8");
  }

  /* —— Media from R2 —— */
  const actMedia = path.match(/^\/api\/media\/activity\/(\d{4})\/([^/]+)$/);
  if (actMedia) {
    const year = actMedia[1];
    const name = decodeURIComponent(actMedia[2]);
    const key = R2.activityFile(year, name);
    const { missingBinding, object } = await r2Get(env, key);
    if (missingBinding) return notConfigured(cors);
    if (!object) return json({ error: "not_found", key }, 404, cors);
    const headers = {
      ...cors,
      "Content-Type": object.httpMetadata?.contentType || contentTypeForName(name),
      "Cache-Control": "public, max-age=300",
      ETag: object.httpEtag || object.etag || "",
    };
    return new Response(object.body, { status: 200, headers });
  }

  const introMedia = path.match(/^\/api\/media\/intro\/([^/]+)$/);
  if (introMedia) {
    const name = decodeURIComponent(introMedia[1]);
    const key = R2.introFile(name);
    const { missingBinding, object } = await r2Get(env, key);
    if (missingBinding) return notConfigured(cors);
    if (!object) return json({ error: "not_found", key }, 404, cors);
    const headers = {
      ...cors,
      "Content-Type": object.httpMetadata?.contentType || contentTypeForName(name),
      "Cache-Control": "public, max-age=300",
      ETag: object.httpEtag || object.etag || "",
    };
    return new Response(object.body, { status: 200, headers });
  }

  return json({ error: "not_found", path }, 404, cors);
}
