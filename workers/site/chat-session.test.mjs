import assert from "node:assert/strict";
import test from "node:test";
import { handleApiRequest } from "./api.js";
import { handleBotRequest, resetBotRateLimitMemory } from "./bot.js";
import { signWebhookBody } from "./chat-webhook.mjs";

globalThis.fetch = async (url, init) => {
  const href = String(url);
  if (href.startsWith("https://api.github.com/user")) {
    const auth = String((init && init.headers && init.headers.Authorization) || "");
    const login = auth.endsWith(" admin") ? "linhhvd" : auth.endsWith(" other") ? "nguoikhac" : "";
    if (!login) return { ok: false, json: async () => ({}) };
    return { ok: true, json: async () => ({ login }) };
  }
  return geminiOk("Xin chào.");
};

function memoryKv() {
  const data = new Map();
  return {
    data,
    async get(k) {
      return data.has(k) ? data.get(k) : null;
    },
    async put(k, v) {
      data.set(k, String(v));
    },
  };
}

function memoryR2() {
  const data = new Map();
  let version = 0;
  const obj = (bytes) => {
    version += 1;
    const etag = "v" + version;
    return {
      etag,
      async text() {
        return new TextDecoder().decode(bytes);
      },
    };
  };
  return {
    data,
    async get(k) {
      return data.get(k) || null;
    },
    async put(k, v, o) {
      const cond = o && o.onlyIf && o.onlyIf.etagMatches;
      if (cond) {
        const cur = data.get(k);
        if (!cur || cur.etag !== cond) return null;
      }
      const b = new TextEncoder().encode(String(v));
      const made = obj(b);
      data.set(k, made);
      return made;
    },
  };
}

function makeEnv(extra = {}) {
  return {
    MINT_DATA: memoryKv(),
    MINT_MEDIA: memoryR2(),
    ADMIN_GITHUB_LOGIN: "linhhvd",
    GEMINI_API_KEY_MINTYOGACOFFEE: "k1",
    PAGES_BASE: "https://mint-yoga-coffee.linh-hvd.workers.dev",
    ...extra,
  };
}

function geminiOk(text) {
  return {
    ok: true,
    status: 200,
    async text() {
      return JSON.stringify({ candidates: [{ content: { parts: [{ text }] }, finishReason: "STOP" }] });
    },
  };
}

async function api(env, method, path, { token, body } = {}) {
  const headers = {};
  if (token) headers.Authorization = "Bearer " + token;
  if (body) headers["Content-Type"] = "application/json";
  const res = await handleApiRequest(
    new Request("https://x.dev" + path, { method, headers, body: body ? JSON.stringify(body) : undefined }),
    env,
    {},
    path.split("?")[0],
  );
  return { status: res.status, json: await res.json() };
}

test("webhook chỉ 1 lần/phiên khách", async () => {
  resetBotRateLimitMemory();
  const hooks = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    const href = String(url);
    if (href === "https://hooks.example/mint") {
      hooks.push({ headers: init.headers, body: init.body });
      return { ok: true, status: 200 };
    }
    if (href.startsWith("https://api.github.com/user")) return original(url, init);
    return geminiOk("Dạ.");
  };
  const env = makeEnv({
    MINT_ADMIN_WEBHOOK_URL: "https://hooks.example/mint",
    MINT_ADMIN_WEBHOOK_SECRET: "s3cret",
  });
  try {
    const first = await api(env, "POST", "/api/chat/message", { body: { q: "Chào", session_id: "sess_guest_01" } });
    const second = await api(env, "POST", "/api/chat/message", { body: { q: "Còn lớp không?", session_id: "sess_guest_01" } });
    assert.equal(first.status, 200);
    assert.equal(second.status, 200);
    assert.equal(hooks.length, 1);
    const payload = JSON.parse(hooks[0].body);
    assert.equal(payload.event, "chat.session_started");
    assert.equal(payload.session_id, "sess_guest_01");
    assert.match(payload.admin_url, /chat_session=sess_guest_01/);
    assert.match(String(hooks[0].headers["X-Mint-Signature"] || ""), /^t=\d+,v1=[0-9a-f]+$/);
    const again = await signWebhookBody("s3cret", hooks[0].body, Number(String(hooks[0].headers["X-Mint-Signature"]).match(/^t=(\d+)/)[1]));
    assert.equal(hooks[0].headers["X-Mint-Signature"], again);
  } finally {
    globalThis.fetch = original;
  }
});

test("admin chat không webhook và không vào list khách", async () => {
  resetBotRateLimitMemory();
  const hooks = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    const href = String(url);
    if (href === "https://hooks.example/mint") {
      hooks.push(1);
      return { ok: true, status: 200 };
    }
    if (href.startsWith("https://api.github.com/user")) return original(url, init);
    return geminiOk("Dạ.");
  };
  const env = makeEnv({ MINT_ADMIN_WEBHOOK_URL: "https://hooks.example/mint" });
  try {
    await api(env, "POST", "/api/chat/message", {
      token: "admin",
      body: { q: "Test admin", session_id: "sess_admin_01" },
    });
    assert.equal(hooks.length, 0);
    const list = await api(env, "GET", "/api/chat/sessions", { token: "admin" });
    assert.equal(list.status, 200);
    assert.equal(list.json.sessions.some((row) => row.session_id === "sess_admin_01"), false);
  } finally {
    globalThis.fetch = original;
  }
});

test("API admin chat: khách 401, không phải admin 403", async () => {
  const env = makeEnv();
  const guest = await api(env, "GET", "/api/chat/sessions");
  assert.equal(guest.status, 401);
  const other = await api(env, "GET", "/api/chat/sessions", { token: "other" });
  assert.equal(other.status, 403);
  const messages = await api(env, "GET", "/api/chat/sessions/sess_guest_01/messages");
  assert.equal(messages.status, 401);
});

test("ghi/đọc phiên + after", async () => {
  resetBotRateLimitMemory();
  const env = makeEnv();
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    if (String(url).startsWith("https://api.github.com/user")) return original(url, init);
    return geminiOk("Trả lời.");
  };
  try {
    await api(env, "POST", "/api/chat/message", { body: { q: "Câu 1", session_id: "sess_guest_02" } });
    await api(env, "POST", "/api/chat/message", { body: { q: "Câu 2", session_id: "sess_guest_02" } });
    const list = await api(env, "GET", "/api/chat/sessions", { token: "admin" });
    assert.equal(list.status, 200);
    assert.equal(list.json.sessions[0].session_id, "sess_guest_02");
    assert.equal(list.json.sessions[0].last_guest_message_preview, "Câu 2");
    const all = await api(env, "GET", "/api/chat/sessions/sess_guest_02/messages", { token: "admin" });
    assert.equal(all.json.messages.length, 4);
    const afterId = all.json.messages[1].id;
    const newer = await api(env, "GET", `/api/chat/sessions/sess_guest_02/messages?after=${encodeURIComponent(afterId)}`, {
      token: "admin",
    });
    assert.equal(newer.json.messages.length, 2);
    assert.equal(newer.json.messages[0].text, "Câu 2");
    const afterIso = all.json.messages[3].at;
    const none = await api(env, "GET", `/api/chat/sessions/sess_guest_02/messages?after=${encodeURIComponent(afterIso)}`, {
      token: "admin",
    });
    assert.equal(none.json.messages.length, 0);
  } finally {
    globalThis.fetch = original;
  }
});

test("thiếu MINT_ADMIN_WEBHOOK_URL không làm lỗi chat", async () => {
  resetBotRateLimitMemory();
  const env = makeEnv();
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    if (String(url).startsWith("https://api.github.com/user")) return original(url, init);
    if (String(url).includes("hooks.example")) throw new Error("không được gọi webhook");
    return geminiOk("Ổn.");
  };
  try {
    const post = await api(env, "POST", "/api/chat/message", { body: { q: "Hello", session_id: "sess_guest_03" } });
    assert.equal(post.status, 200);
    assert.equal(post.json.answer, "Ổn.");
    const get = await handleBotRequest(
      new Request("https://x.dev/bot?q=Hello&session_id=sess_guest_03b"),
      env,
    );
    assert.equal(get.answer, "Ổn.");
    assert.equal(get.session_id, "sess_guest_03b");
  } finally {
    globalThis.fetch = original;
  }
});

test("GET /bot không session_id vẫn tương thích, không lưu phiên", async () => {
  resetBotRateLimitMemory();
  const env = makeEnv();
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    if (String(url).startsWith("https://api.github.com/user")) return original(url, init);
    return geminiOk("Cũ.");
  };
  try {
    const result = await handleBotRequest(new Request("https://x.dev/bot?q=Hello"), env);
    assert.deepEqual(result, { answer: "Cũ." });
    const list = await api(env, "GET", "/api/chat/sessions", { token: "admin" });
    assert.equal(list.json.sessions.length, 0);
  } finally {
    globalThis.fetch = original;
  }
});
