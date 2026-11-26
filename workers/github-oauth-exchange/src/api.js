/**
 * Data API: GET public · PUT/DELETE admin (Bearer GitHub).
 */

import { KV, R2, contentTypeForName } from "./keys.js";
import { requireAdmin } from "./auth.js";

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

async function r2Get(env, key) {
  if (!env.MINT_MEDIA) return { missingBinding: true, object: null };
  return { missingBinding: false, object: await env.MINT_MEDIA.get(key) };
}

async function r2Head(env, key) {
  if (!env.MINT_MEDIA) return { missingBinding: true, object: null };
  return { missingBinding: false, object: await env.MINT_MEDIA.head(key) };
}

async function r2PutBase64(env, key, contentBase64, contentType) {
  if (!env.MINT_MEDIA) return { missingBinding: true };
  const bin = Uint8Array.from(atob(String(contentBase64 || "")), (c) => c.charCodeAt(0));
  await env.MINT_MEDIA.put(key, bin, {
    httpMetadata: { contentType: contentType || contentTypeForName(key) },
  });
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

  /* —— Writes need admin —— */
  const isWrite = method === "PUT" || method === "POST" || method === "DELETE";
  if (isWrite) {
    const auth = await requireAdmin(request, env);
    if (!auth.ok) return json({ error: auth.error, login: auth.login }, auth.status, cors);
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

  if (path === "/api/activity/years") {
    if (method === "GET") {
      const { missingBinding, value } = await kvGet(env, KV.activityYears);
      if (missingBinding) return notConfigured(cors);
      if (value == null) return text("", 404, cors);
      return text(value, 200, cors);
    }
    if (method === "PUT") {
      const body = await readTextBody(request);
      const { missingBinding } = await kvPut(env, KV.activityYears, body);
      if (missingBinding) return notConfigured(cors);
      return json({ ok: true }, 200, cors);
    }
  }

  const yearList = path.match(/^\/api\/activity\/(\d{4})\/list$/);
  if (yearList) {
    const year = yearList[1];
    const key = KV.activityYearList(year);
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
      return json({ ok: true }, 200, cors);
    }
  }

  const yearMeta = path.match(/^\/api\/activity\/(\d{4})\/meta$/);
  if (yearMeta) {
    const year = yearMeta[1];
    const key = KV.activityYearMeta(year);
    if (method === "GET") {
      const { missingBinding, value } = await kvGet(env, key);
      if (missingBinding) return notConfigured(cors);
      if (value == null) return json({ error: "not_found" }, 404, cors);
      return text(value, 200, cors, "application/json; charset=utf-8");
    }
    if (method === "PUT") {
      const body = await readTextBody(request);
      const { missingBinding } = await kvPut(env, key, body);
      if (missingBinding) return notConfigured(cors);
      return json({ ok: true }, 200, cors);
    }
  }

  const actMedia = path.match(/^\/api\/media\/activity\/(\d{4})\/([^/]+)$/);
  if (actMedia) {
    const year = actMedia[1];
    const name = decodeURIComponent(actMedia[2]);
    const key = R2.activityFile(year, name);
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
      const body = await readJsonBody(request);
      if (!body || !body.contentBase64) {
        return json({ error: "missing_contentBase64" }, 400, cors);
      }
      const { missingBinding } = await r2PutBase64(
        env,
        key,
        body.contentBase64,
        body.contentType || contentTypeForName(name)
      );
      if (missingBinding) return notConfigured(cors);
      return json({ ok: true, key }, 200, cors);
    }
    if (method === "DELETE") {
      const { missingBinding } = await r2Delete(env, key);
      if (missingBinding) return notConfigured(cors);
      return json({ ok: true, key }, 200, cors);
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
  }

  return json({ error: "not_found", path, method }, 404, cors);
}
