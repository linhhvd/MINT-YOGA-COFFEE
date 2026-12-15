import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { handleApiRequest } from "./api.js";
import { publishStatus, publishStep } from "./publish.mjs";

/*
 * Kho trống: anh đã xoá sạch ảnh hoạt động + bài viết (index, list năm, meta, nháp, bộ đếm đều không có).
 * Worker phải coi là "chưa có gì", không lỗi; bài đầu tiên / ảnh đầu tiên tạo được từ đầu.
 * (Chỉnh bởi Grok Bot (Coder) — 15/12/2026, kho trống)
 */
const require = createRequire(import.meta.url);
require("../../js/admin-pure.js");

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
  let version = 0;
  const obj = (bytes, meta) => {
    version += 1;
    const etag = "v" + version;
    return {
      etag,
      httpEtag: '"' + etag + '"',
      size: bytes.byteLength,
      httpMetadata: meta,
      async text() { return new TextDecoder().decode(bytes); },
      async arrayBuffer() { return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength); },
    };
  };
  return {
    data,
    async get(k) { return data.get(k) || null; },
    async head(k) { return data.get(k) || null; },
    async put(k, v, o) {
      const cond = o && o.onlyIf && o.onlyIf.etagMatches;
      if (cond) {
        const cur = data.get(k);
        if (!cur || cur.etag !== cond) return null;
      }
      const b = v instanceof ArrayBuffer ? new Uint8Array(v) : v instanceof Uint8Array ? v : new TextEncoder().encode(String(v));
      const made = obj(b, o && o.httpMetadata);
      data.set(k, made);
      return made;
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

async function call(env, method, path, body, { type = "text/plain", guest = false } = {}) {
  const headers = guest ? {} : { Authorization: "Bearer t", "Content-Type": type };
  const res = await handleApiRequest(new Request("https://x.dev" + path, { method, headers, body }), env, {}, path);
  return { status: res.status, text: await res.text() };
}

async function publishAll(env) {
  const status = await publishStatus(env);
  for (const section of status.sections.filter((s) => s.changed)) {
    let step;
    do step = await publishStep(env, section.id);
    while (!step.done);
  }
}

const reserve = (env, kind, count) => call(env, "POST", "/api/counters/reserve", JSON.stringify({ kind, count }), { type: "application/json" });

test("kho trống: đọc index bài / list năm → 404; trạng thái xuất bản + bảo trì không lỗi, không nháp", async () => {
  const env = makeEnv();
  assert.equal((await call(env, "GET", "/api/essays/index", undefined, { guest: true })).status, 404);
  assert.equal((await call(env, "GET", "/api/essays/index")).status, 404);
  assert.equal((await call(env, "GET", "/api/photo/years", undefined, { guest: true })).status, 404);
  assert.equal((await call(env, "GET", "/api/photo/2026/list")).status, 404);
  const pub = await call(env, "GET", "/api/publish");
  assert.equal(pub.status, 200);
  assert.equal(JSON.parse(pub.text).dirty, false);
  const maint = await call(env, "GET", "/api/maintenance");
  assert.equal(maint.status, 200);
  assert.equal(JSON.parse(maint.text).drafts, 0);
});

test("kho trống: Bảo trì không tạo nháp, tạo lại 4 bộ đếm từ 1", async () => {
  const env = makeEnv();
  const run = await call(env, "POST", "/api/maintenance/run", "{}", { type: "application/json" });
  assert.equal(run.status, 200);
  const body = JSON.parse(run.text);
  assert.equal(body.ok, true);
  assert.equal(body.restored, false);
  assert.equal(body.liveChanges, 4);
  assert.deepEqual([...env.MINT_MEDIA.data.keys()].filter((k) => k.startsWith("draft/")), []);
  assert.deepEqual([...env.MINT_MEDIA.data.keys()].filter((k) => k.startsWith("counters/")).sort(), ["counters/essay-image.json", "counters/essay-text.json", "counters/essay.json", "counters/photo.json"]);
  assert.ok(body.counters.every((row) => row.created && row.to === 1));
  assert.deepEqual([...env.MINT_DATA.data.keys()].filter((k) => k.startsWith("draft/")), []);
});

const bootstrap = (env) => call(env, "POST", "/api/maintenance/run", "{}", { type: "application/json" });

test("kho trống: thiếu bộ đếm → counter_missing; sau Bảo trì bắt đầu photo_0000001 / pic_0000001 / text_0000001 / 001", async () => {
  const env = makeEnv();
  for (const kind of ["photo", "essay-image", "essay-text", "essay"]) {
    const r = await reserve(env, kind, 1);
    assert.equal(r.status, 409);
    assert.equal(JSON.parse(r.text).error, "counter_missing");
  }
  await bootstrap(env);
  for (const [kind, stem] of [["photo", "photo_0000001"], ["essay-image", "pic_0000001"], ["essay-text", "text_0000001"], ["essay", "001"]]) {
    const r = await reserve(env, kind, 1);
    assert.equal(r.status, 200);
    assert.deepEqual(JSON.parse(r.text).stems, [stem]);
  }
});

test("kho trống: bài đầu tiên (001) ghi nháp kèm index, xuất bản khi Khách chưa có index", async () => {
  const env = makeEnv();
  await bootstrap(env);
  const t = JSON.parse((await reserve(env, "essay-text", 1)).text).stems[0] + ".txt";
  const p = JSON.parse((await reserve(env, "essay-image", 1)).text).stems[0] + ".webp";
  assert.equal(t, "text_0000001.txt");
  assert.equal(p, "pic_0000001.webp");
  await call(env, "PUT", "/api/media/essay/001/" + t, "Nội dung\n");
  await call(env, "PUT", "/api/media/essay/001/" + p, "img", { type: "image/webp" });
  await call(env, "PUT", "/api/essays/001/meta", JSON.stringify({ title: "Bài đầu tiên", date: "15/12/2026", parts: [t, p] }), { type: "application/json" });
  await call(env, "PUT", "/api/essays/index", JSON.stringify({ nextId: 2, ids: ["001"] }), { type: "application/json" });
  /* Nháp: admin đọc thấy; khách vẫn 404. */
  assert.deepEqual(JSON.parse((await call(env, "GET", "/api/essays/index")).text).ids, ["001"]);
  assert.equal((await call(env, "GET", "/api/essays/index", undefined, { guest: true })).status, 404);
  const st = await publishStatus(env);
  assert.equal(st.sections.find((s) => s.id === "essays").changed, true);
  await publishAll(env);
  assert.deepEqual(JSON.parse((await call(env, "GET", "/api/essays/index", undefined, { guest: true })).text).ids, ["001"]);
  assert.equal((await call(env, "GET", "/api/media/essay/001/" + p, undefined, { guest: true })).status, 200);
  assert.equal((await call(env, "GET", "/api/media/essay/001/" + t, undefined, { guest: true })).status, 200);
  assert.equal([...env.MINT_MEDIA.data.keys()].some((k) => k.startsWith("draft/")), false);
  const run = JSON.parse((await call(env, "POST", "/api/maintenance/run", "{}", { type: "application/json" })).text);
  assert.equal(run.restored, false);
  assert.deepEqual(run.essays.restored, []);
  assert.deepEqual(run.essays.notFound, []);
});

test("kho trống: ảnh đầu tiên của năm tạo _years + list năm trong nháp, xuất bản được", async () => {
  const env = makeEnv();
  await bootstrap(env);
  const stem = JSON.parse((await reserve(env, "photo", 1)).text).stems[0];
  assert.equal(stem, "photo_0000001");
  await call(env, "PUT", "/api/media/photo/2026/" + stem + ".webp", "img", { type: "image/webp" });
  await call(env, "PUT", "/api/photo/2026/list", stem + ".webp\n");
  await call(env, "PUT", "/api/photo/years", "2026\n");
  await publishAll(env);
  assert.equal((await call(env, "GET", "/api/photo/years", undefined, { guest: true })).text.trim(), "2026");
  assert.equal((await call(env, "GET", "/api/photo/2026/list", undefined, { guest: true })).text.trim(), "photo_0000001.webp");
  assert.equal((await call(env, "GET", "/api/media/photo/2026/photo_0000001.webp", undefined, { guest: true })).status, 200);
});

test("client: không còn câu «chạy migrate»; index bài thiếu = danh sách rỗng", () => {
  const dir = new URL("../../js/", import.meta.url);
  for (const f of ["admin-essays.js", "admin.js", "main.js", "data-api.js", "maintenance-ui.js", "publish-ui.js"]) {
    assert.doesNotMatch(readFileSync(new URL(f, dir), "utf8"), /chạy migrate/i, f);
  }
  const essays = readFileSync(new URL("admin-essays.js", dir), "utf8");
  assert.match(essays, /indexData = String\(raw\)\.trim\(\) \? JSON\.parse\(raw\) : \{ nextId: 1, ids: \[\] \}/);
  const api = readFileSync(new URL("data-api.js", dir), "utf8");
  assert.match(api, /essaysIndex: \(\) => getTextOrEmpty\("\/essays\/index"\)/);
  const main = readFileSync(new URL("main.js", dir), "utf8");
  assert.match(main, /if \(!String\(raw\)\.trim\(\)\) return \[\];/);
});
