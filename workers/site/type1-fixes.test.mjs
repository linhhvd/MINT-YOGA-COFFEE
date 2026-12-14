import assert from "node:assert/strict";
import test from "node:test";
import { handleApiRequest } from "./api.js";
import { publishStatus, publishStep } from "./publish.mjs";

/* Sửa lỗi loại 1 (14/12/2026): test tái hiện lỗi trước, rồi giữ không tái phát. */

globalThis.fetch = async () => ({ ok: true, json: async () => ({ login: "linhhvd" }) });

function memoryKv() {
  const data = new Map();
  return {
    data,
    async get(k) { return data.has(k) ? data.get(k) : null; },
    async put(k, v) { data.set(k, String(v)); },
    async delete(k) { data.delete(k); },
    async list({ prefix = "" } = {}) {
      return { keys: [...data.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true };
    },
  };
}

function memoryR2() {
  const data = new Map();
  const obj = (bytes, meta) => ({
    httpEtag: "e" + bytes.byteLength + "-" + [...bytes].reduce((a, b) => (a * 31 + b) % 1000003, 7),
    size: bytes.byteLength,
    httpMetadata: meta,
    body: bytes,
    async text() { return new TextDecoder().decode(bytes); },
    async arrayBuffer() { return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength); },
  });
  return {
    data,
    async get(k) { return data.get(k) || null; },
    async head(k) { return data.get(k) || null; },
    async put(k, v, o) {
      const b = v instanceof ArrayBuffer ? new Uint8Array(v) : v instanceof Uint8Array ? v : new TextEncoder().encode(String(v));
      data.set(k, obj(b, o && o.httpMetadata));
    },
    async delete(k) { data.delete(k); },
    async list({ prefix = "" } = {}) {
      return { objects: [...data.keys()].filter((k) => k.startsWith(prefix)).map((key) => ({ key })), truncated: false };
    },
  };
}

function makeEnv() {
  return { MINT_DATA: memoryKv(), MINT_MEDIA: memoryR2(), ADMIN_GITHUB_LOGIN: "linhhvd", ADMIN_BOT_LOGIN: "linhhvd" };
}

/** Admin (Bearer) hoặc khách (guest: true, không header). */
async function call(env, method, path, body, { type = "text/plain", guest = false } = {}) {
  const headers = guest ? {} : { Authorization: "Bearer t", "Content-Type": type };
  const res = await handleApiRequest(new Request("https://x.dev" + path, { method, headers, body }), env, {}, path);
  return { status: res.status, text: await res.text() };
}

async function publish(env, section) {
  let step;
  do step = await publishStep(env, section);
  while (!step.done);
  return step;
}

async function seedPhotoYear(env, year, names) {
  await call(env, "PUT", "/api/photo/years", year + "\n");
  for (const n of names) await call(env, "PUT", "/api/media/photo/" + year + "/" + n, "img-" + n, { type: "image/webp" });
  await call(env, "PUT", "/api/photo/" + year + "/list", names.join("\n") + "\n");
  await call(env, "PUT", "/api/photo/" + year + "/meta", JSON.stringify({ nextId: names.length + 1 }));
  await publish(env, "photos");
}

test("lỗi 2: gỡ hết ảnh một năm ở nháp thì list nháp rỗng, không rơi về list khách", async () => {
  const env = makeEnv();
  await seedPhotoYear(env, "2025", ["0001.webp", "0002.webp"]);
  await call(env, "DELETE", "/api/media/photo/2025/0001.webp");
  await call(env, "DELETE", "/api/media/photo/2025/0002.webp");
  await call(env, "DELETE", "/api/photo/2025/list");
  await call(env, "DELETE", "/api/photo/2025/meta");
  await call(env, "PUT", "/api/photo/years", "");
  const draftList = await call(env, "GET", "/api/photo/2025/list");
  assert.equal(draftList.status, 200);
  assert.equal(draftList.text, "");
  /* Khách vẫn thấy bản đã xuất bản cho tới khi xuất bản. */
  const guestList = await call(env, "GET", "/api/photo/2025/list", undefined, { guest: true });
  assert.equal(guestList.text, "0001.webp\n0002.webp\n");
});

test("lỗi 2: xuất bản sau khi gỡ năm thì bản khách sạch năm đó (R2 và KV)", async () => {
  const env = makeEnv();
  await seedPhotoYear(env, "2025", ["0001.webp"]);
  await call(env, "DELETE", "/api/media/photo/2025/0001.webp");
  await call(env, "DELETE", "/api/photo/2025/list");
  await call(env, "DELETE", "/api/photo/2025/meta");
  await call(env, "PUT", "/api/photo/years", "");
  assert.equal((await publishStatus(env)).sections.find((s) => s.id === "photos").changed, true);
  await publish(env, "photos");
  const r2 = [...env.MINT_MEDIA.data.keys()].filter((k) => k.includes("2025"));
  const kv = [...env.MINT_DATA.data.keys()].filter((k) => k.includes("2025"));
  assert.deepEqual(r2, []);
  assert.deepEqual(kv, []);
  assert.equal((await publishStatus(env)).dirty, false);
  const guest = await call(env, "GET", "/api/photo/2025/list", undefined, { guest: true });
  assert.equal(guest.status, 404);
});

test("lỗi 2: gỡ hết rồi up ảnh mới cùng năm, ảnh cũ không sống lại", async () => {
  const env = makeEnv();
  await seedPhotoYear(env, "2025", ["0001.webp", "0002.webp"]);
  await call(env, "DELETE", "/api/media/photo/2025/0001.webp");
  await call(env, "DELETE", "/api/media/photo/2025/0002.webp");
  await call(env, "DELETE", "/api/photo/2025/list");
  await call(env, "DELETE", "/api/photo/2025/meta");
  await call(env, "PUT", "/api/photo/years", "");
  /* Client up ảnh mới: đọc list nháp, nối tên mới (như uploadFiles/loadYearState). */
  const before = (await call(env, "GET", "/api/photo/2025/list")).text;
  const names = before.split("\n").filter(Boolean);
  names.push("0003.webp");
  await call(env, "PUT", "/api/media/photo/2025/0003.webp", "new", { type: "image/webp" });
  await call(env, "PUT", "/api/photo/2025/list", names.join("\n") + "\n");
  await call(env, "PUT", "/api/photo/years", "2025\n");
  /* Bảo trì mới (14/12/2026): còn nháp thì không chạy (409), list nháp giữ nguyên. */
  assert.equal((await call(env, "POST", "/api/maintenance/run", "{}", { type: "application/json" })).status, 409);
  assert.equal((await call(env, "GET", "/api/photo/2025/list")).text, "0003.webp\n");
  await publish(env, "photos");
  const live = [...env.MINT_MEDIA.data.keys()].filter((k) => k.startsWith("activity/2025/")).sort();
  assert.deepEqual(live, ["activity/2025/0003.webp", "activity/2025/_list.txt", "activity/2025/_meta.json"]);
});

async function seedEssay(env, id, title) {
  await call(env, "PUT", "/api/media/essay/" + id + "/" + id + "-van-ban.txt", "Body " + id + "\n");
  await call(env, "PUT", "/api/essays/" + id + "/meta", JSON.stringify({ title, date: "01/01/2026", parts: [id + "-van-ban.txt"] }), { type: "application/json" });
}

test("lỗi 1: bài đã xoá và đã xuất bản không sống lại khi chạy Bảo trì", async () => {
  const env = makeEnv();
  await seedEssay(env, "001", "Một");
  await seedEssay(env, "002", "Hai");
  await call(env, "PUT", "/api/essays/index", JSON.stringify({ nextId: 3, ids: ["002", "001"] }), { type: "application/json" });
  await publish(env, "essays");
  await call(env, "DELETE", "/api/essays/002");
  await call(env, "PUT", "/api/essays/index", JSON.stringify({ nextId: 3, ids: ["001"] }), { type: "application/json" });
  await publish(env, "essays");
  assert.deepEqual([...env.MINT_DATA.data.keys()].filter((k) => k.startsWith("essays/002")), []);
  assert.deepEqual([...env.MINT_MEDIA.data.keys()].filter((k) => k.startsWith("essays/002")), []);
  assert.equal((await call(env, "POST", "/api/maintenance/run", "{}", { type: "application/json" })).status, 200);
  assert.deepEqual(JSON.parse((await call(env, "GET", "/api/essays/index")).text).ids, ["001"]);
  assert.equal((await publishStatus(env)).dirty, false);
});

test("lỗi 1: meta KV sót (chỉ KV, hoặc chỉ _meta.json chép từ KV) không làm bài sống lại", async () => {
  const env = makeEnv();
  await seedEssay(env, "001", "Một");
  await call(env, "PUT", "/api/essays/index", JSON.stringify({ nextId: 3, ids: ["001"] }), { type: "application/json" });
  await publish(env, "essays");
  /* Dữ liệu sót từ trước khi sửa: KV meta bài 002 còn, R2 không có file. */
  await env.MINT_DATA.put("essays/002/meta", JSON.stringify({ title: "Ma", date: "01/01/2026", parts: ["002-van-ban.txt"] }));
  assert.equal((await call(env, "POST", "/api/maintenance/run", "{}", { type: "application/json" })).status, 200);
  assert.deepEqual(JSON.parse((await call(env, "GET", "/api/essays/index")).text).ids, ["001"]);
  /* Khách đọc meta 002 → chép KV sang R2 _meta.json; vẫn không được khôi phục. */
  await call(env, "GET", "/api/essays/002/meta", undefined, { guest: true });
  assert.equal((await call(env, "POST", "/api/maintenance/run", "{}", { type: "application/json" })).status, 200);
  assert.deepEqual(JSON.parse((await call(env, "GET", "/api/essays/index")).text).ids, ["001"]);
});

test("lỗi 1 (bảo trì mới): còn bài nháp chưa xuất bản thì Bảo trì từ chối, không đụng nháp", async () => {
  const env = makeEnv();
  await seedEssay(env, "001", "Một");
  await call(env, "PUT", "/api/essays/index", JSON.stringify({ nextId: 2, ids: ["001"] }), { type: "application/json" });
  await publish(env, "essays");
  await seedEssay(env, "002", "Nháp");
  const res = await call(env, "POST", "/api/maintenance/run", "{}", { type: "application/json" });
  assert.equal(res.status, 409);
  assert.deepEqual(JSON.parse((await call(env, "GET", "/api/essays/index")).text).ids, ["001"]);
  assert.ok(env.MINT_MEDIA.data.has("draft/essays/002/002-van-ban.txt"));
});

test("lỗi 3: để trống Mô hình 2 (tắt) thì mục bot có thay đổi và xuất bản được", async () => {
  const env = makeEnv();
  assert.equal((await publishStatus(env)).dirty, false);
  await call(env, "PUT", "/api/bot/model2", "");
  const bot = (await publishStatus(env)).sections.find((s) => s.id === "bot");
  assert.equal(bot.changed, true);
  const step = await publish(env, "bot");
  assert.equal(env.MINT_DATA.data.get("bot/model2"), "");
  assert.equal((await call(env, "GET", "/api/bot/model2", undefined, { guest: true })).text, "");
  assert.equal((await publishStatus(env)).dirty, false);
  const { publishReady } = await import("./publish.mjs");
  assert.equal((await publishReady(env, "bot", step.fingerprint)).ready, true);
});

test("lỗi 3: bản khách chưa có gì và nháp chưa sửa thì mọi mục không thay đổi", async () => {
  const env = makeEnv();
  await env.MINT_DATA.put("news/json", '{"items":[]}');
  const status = await publishStatus(env);
  assert.deepEqual(status.sections.filter((s) => s.changed).map((s) => s.id), []);
});
