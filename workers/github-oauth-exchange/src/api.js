/**
 * Public data API (phase 1): health + ping bindings.
 * Phase 2+: GET/PUT news, schedule, intro, activity, essays.
 */

function json(data, status, extraHeaders) {
  return new Response(JSON.stringify(data, null, 0), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...(extraHeaders || {}),
    },
  });
}

/**
 * @param {Request} request
 * @param {object} env
 * @param {Record<string, string>} cors
 * @param {string} path pathname without trailing slash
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
        /* missing object vẫn là binding OK */
        r2Probe = "ok";
      }
    }
    return json(
      {
        ok: kvOk && r2Ok,
        service: "mint-oauth-exchange",
        phase: 1,
        bindings: {
          MINT_DATA: kvOk ? kvProbe || "ok" : "missing",
          MINT_MEDIA: r2Ok ? r2Probe || "ok" : "missing",
        },
        routes: ["/api/health"],
      },
      kvOk && r2Ok ? 200 : 503,
      cors
    );
  }

  return json({ error: "not_found", path }, 404, cors);
}
