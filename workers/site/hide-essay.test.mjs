import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import { handleApiRequest } from "./api.js";
import { publishStatus, publishStep } from "./publish.mjs";

/*
 * Ẩn / hiện bài viết (essays/_hidden.json, chỉ Khách) + bộ đếm số bài + thiếu bộ đếm + Bảo trì bộ đếm theo danh sách.
 * (Chỉnh bởi Grok Bot (Coder) — 15/12/2026)
 */
const require = createRequire(import.meta.url);
const pure = require("../../js/admin-pure.js");

/* Token "t" = admin linhhvd; token "x" = người khác (không phải admin). */
globalThis.fetch = async (url, init) => {
  const auth = String((init && init.headers && init.headers.Authorization) || "");
  return { ok: true, json: async () => ({ login: auth.endsWith(" x") ? "nguoikhac" : "linhhvd" }) };
};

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

/** R2 giả có etag + onlyIf.etagMatches (put trả null khi lệch, như R2 thật). */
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
  const r2 = {
    data,
    beforePut: null,
    async get(k) { return data.get(k) || null; },
    async head(k) { return data.get(k) || null; },
    async put(k, v, o) {
      if (r2.beforePut) await r2.beforePut(k);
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
  return r2;
}

function makeEnv() {
  return { MINT_DATA: memoryKv(), MINT_MEDIA: memoryR2(), ADMIN_GITHUB_LOGIN: "linhhvd", ADMIN_BOT_LOGIN: "linhhvd" };
}

async function call(env, method, path, body, { type = "text/plain", guest = false, token = "t" } = {}) {
  const headers = guest ? {} : { Authorization: "Bearer " + token, "Content-Type": type };
  const res = await handleApiRequest(new Request("https://x.dev" + path, { method, headers, body }), env, {}, path);
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch (error) { json = null; }
  return { status: res.status, text, json };
}


const JSONT = { type: "application/json" };
const run = (env) => call(env, "POST", "/api/maintenance/run", "{}", JSONT);
const toggle = (env, id, hidden, opts = {}) => call(env, "POST", "/api/essays/hidden", JSON.stringify({ id, hidden }), { ...JSONT, ...opts });
const hiddenText = async (env) => {
  const obj = await env.MINT_MEDIA.get("essays/_hidden.json");
  return obj ? obj.text() : null;
};
const draftKeys = (env) => [
  ...[...env.MINT_MEDIA.data.keys()].filter((k) => k.startsWith("draft/")),
  ...[...env.MINT_DATA.data.keys()].filter((k) => k.startsWith("draft/")),
].sort();

async function publishAll(env) {
  const status = await publishStatus(env);
  for (const section of status.sections.filter((s) => s.changed)) {
    let step;
    do step = await publishStep(env, section.id);
    while (!step.done);
  }
}

/** Khách: 2 bài 001, 002 + 4 bộ đếm đúng. */
async function seedSite(env) {
  for (const kind of ["essay", "essay-image", "essay-text", "photo"]) await env.MINT_MEDIA.put("counters/" + kind + ".json", '{"next":1}');
  for (const id of ["001", "002"]) {
    const t = (await call(env, "POST", "/api/counters/reserve", '{"kind":"essay-text","count":1}', JSONT)).json.stems[0] + ".txt";
    const got = (await call(env, "POST", "/api/counters/reserve", '{"kind":"essay","count":1}', JSONT)).json.stems[0];
    assert.equal(got, id);
    await call(env, "PUT", "/api/media/essay/" + id + "/" + t, "Bài " + id + "\n");
    await call(env, "PUT", "/api/essays/" + id + "/meta", JSON.stringify({ title: "Bài " + id, date: "01/12/2026", parts: [t] }), JSONT);
  }
  await call(env, "PUT", "/api/essays/index", JSON.stringify({ nextId: 3, ids: ["002", "001"] }), JSONT);
  await publishAll(env);
  assert.deepEqual(draftKeys(env), []);
}

test("ẩn/hiện: API cần admin; sai dữ liệu 400; bài chỉ có ở Nháp 409 not_published", async () => {
  const env = makeEnv();
  await seedSite(env);
  assert.equal((await toggle(env, "001", true, { guest: true })).status, 401);
  assert.equal((await call(env, "GET", "/api/essays/hidden", undefined, { guest: true })).status, 401);
  const other = await toggle(env, "001", true, { token: "x" });
  assert.equal(other.status, 403);
  assert.equal(other.json.error, "not_admin");
  assert.equal((await call(env, "POST", "/api/essays/hidden", '{"id":"001"}', JSONT)).status, 400);
  assert.equal((await toggle(env, "abc", true)).status, 400);
  /* Bài mới chỉ ở Nháp: không ẩn được. */
  await call(env, "PUT", "/api/essays/003/meta", JSON.stringify({ title: "Mới", date: "15/12/2026", parts: [] }), JSONT);
  await call(env, "PUT", "/api/essays/index", JSON.stringify({ nextId: 4, ids: ["003", "002", "001"] }), JSONT);
  const locked = await toggle(env, "003", true);
  assert.equal(locked.status, 409);
  assert.equal(locked.json.error, "not_published");
  assert.equal(await hiddenText(env), null);
});

test("ẩn/hiện: khách không thấy bài ẩn, mở bài ẩn = 404; admin thấy đủ; có hiệu lực ngay dù đang có nháp", async () => {
  const env = makeEnv();
  await seedSite(env);
  /* Đang có nháp ở mục Bài viết. */
  await call(env, "PUT", "/api/essays/001/meta", JSON.stringify({ title: "Bài 001 sửa", date: "01/12/2026", parts: [] }), JSONT);
  assert.equal((await publishStatus(env)).dirty, true);
  const res = await toggle(env, "001", true);
  assert.equal(res.status, 200);
  assert.deepEqual(res.json.ids, ["001"]);
  assert.deepEqual(JSON.parse(await hiddenText(env)).ids, ["001"]);
  assert.equal(env.MINT_MEDIA.data.has("draft/essays/_hidden.json"), false, "không có bản nháp");
  const guestIndex = JSON.parse((await call(env, "GET", "/api/essays/index", undefined, { guest: true })).text);
  assert.deepEqual(guestIndex.ids, ["002"]);
  assert.equal((await call(env, "GET", "/api/essays/001/meta", undefined, { guest: true })).status, 404);
  assert.equal((await call(env, "GET", "/api/essays/002/meta", undefined, { guest: true })).status, 200);
  /* Admin đọc bằng phiên: đủ bài, kèm danh sách ẩn + bài đã xuất bản. */
  assert.deepEqual(JSON.parse((await call(env, "GET", "/api/essays/index")).text).ids, ["002", "001"]);
  assert.equal((await call(env, "GET", "/api/essays/001/meta")).status, 200);
  const info = (await call(env, "GET", "/api/essays/hidden")).json;
  assert.deepEqual(info.ids, ["001"]);
  assert.deepEqual(info.published.sort(), ["001", "002"]);
  /* Ẩn lần nữa không đổi gì; hiện lại → khách thấy ngay. */
  assert.equal((await toggle(env, "001", true)).json.changed, false);
  assert.equal((await toggle(env, "1", false)).json.changed, true);
  assert.deepEqual(JSON.parse((await call(env, "GET", "/api/essays/index", undefined, { guest: true })).text).ids, ["002", "001"]);
  assert.deepEqual(JSON.parse(await hiddenText(env)).ids, []);
});

test("ẩn/hiện: ghi có điều kiện etag, hai lần ghi chen nhau không mất id", async () => {
  const env = makeEnv();
  await seedSite(env);
  await toggle(env, "001", true);
  let raced = false;
  env.MINT_MEDIA.beforePut = async (key) => {
    if (key !== "essays/_hidden.json" || raced) return;
    raced = true;
    env.MINT_MEDIA.beforePut = null;
    await toggle(env, "002", true); /* chen giữa đọc và ghi */
  };
  await toggle(env, "001", false);
  assert.ok(raced);
  assert.deepEqual(JSON.parse(await hiddenText(env)).ids, ["002"]);
});

test("xuất bản: không chép/ghi đè _hidden.json; xoá bài thì bỏ id khỏi danh sách ẩn", async () => {
  const env = makeEnv();
  await seedSite(env);
  await toggle(env, "001", true);
  await toggle(env, "002", true);
  const before = env.MINT_MEDIA.data.get("essays/_hidden.json");
  /* Sửa bài 002 rồi xuất bản: file danh sách ẩn y nguyên (cùng etag). Một bản draft/ lạc cũng không được chép. */
  await call(env, "PUT", "/api/essays/002/meta", JSON.stringify({ title: "Bài 002 sửa", date: "01/12/2026", parts: [] }), JSONT);
  await env.MINT_MEDIA.put("draft/essays/_hidden.json", '{"ids":[]}');
  await publishAll(env);
  assert.equal(env.MINT_MEDIA.data.get("essays/_hidden.json").etag, before.etag);
  assert.deepEqual(JSON.parse(await hiddenText(env)).ids, ["001", "002"]);
  assert.equal(env.MINT_MEDIA.data.has("draft/essays/_hidden.json"), false);
  /* Xoá bài 001 rồi xuất bản → id 001 rời danh sách ẩn. */
  await call(env, "DELETE", "/api/essays/001");
  await call(env, "PUT", "/api/essays/index", JSON.stringify({ nextId: 3, ids: ["002"] }), JSONT);
  await publishAll(env);
  assert.deepEqual(JSON.parse(await hiddenText(env)).ids, ["002"]);
  assert.equal(env.MINT_MEDIA.data.has("essays/001/_meta.json"), false);
});

test("bảo trì: dọn id ẩn không còn trên Khách, có dòng «Đã dọn danh sách bài ẩn»; không có gì thì không báo", async () => {
  const env = makeEnv();
  await seedSite(env);
  await toggle(env, "002", true);
  await env.MINT_MEDIA.put("essays/_hidden.json", JSON.stringify({ ids: ["002", "009"] }));
  const res = await run(env);
  assert.equal(res.status, 200);
  assert.deepEqual(res.json.essays.hiddenPruned, ["009"]);
  assert.deepEqual(JSON.parse(await hiddenText(env)).ids, ["002"]);
  /* Id 009 (ẩn, đã mất) vẫn được tính cho bộ đếm số bài trước khi dọn: không cấp lại 009. */
  assert.deepEqual(res.json.counters, [{ kind: "essay", from: 3, to: 10, created: false }]);
  const lines = pure.maintenanceSummaryLines(res.json).map((row) => row.text);
  assert.ok(lines.includes("Đã dọn danh sách bài ẩn"));
  assert.ok(lines.includes("Đã sửa bộ đếm tên file"));
  const again = await run(env);
  assert.deepEqual(again.json.essays.hiddenPruned, []);
  assert.deepEqual(again.json.counters, []);
  const lines2 = pure.maintenanceSummaryLines(again.json).map((row) => row.text);
  assert.equal(lines2.includes("Đã dọn danh sách bài ẩn"), false);
  assert.deepEqual(lines2, ["Không có lỗi"]);
});

test("bảo trì: tạo lại bộ đếm thiếu theo danh sách Khách + Nháp, ảnh lạc bị xóa không tính; không bao giờ hạ", async () => {
  const env = makeEnv();
  await seedSite(env);
  /* Khách: list ảnh 2026 có photo_0000004; ảnh lạc photo_0000012 không có trong list → Bảo trì xóa (16/12/2026). */
  await env.MINT_MEDIA.put("activity/_years.txt", "2026\n");
  await env.MINT_DATA.put("activity/years", "2026\n");
  await env.MINT_MEDIA.put("activity/2026/photo_0000004.webp", "a");
  await env.MINT_MEDIA.put("activity/2026/photo_0000012.mp4", "b");
  await env.MINT_MEDIA.put("activity/2026/_list.txt", "photo_0000004.webp\n");
  await env.MINT_DATA.put("activity/2026/list", "photo_0000004.webp\n");
  /* Xoá cả 4 bộ đếm; bộ đếm khối chữ đặt cao hơn cần → giữ nguyên. */
  for (const kind of ["essay", "essay-image", "photo"]) env.MINT_MEDIA.data.delete("counters/" + kind + ".json");
  await env.MINT_MEDIA.put("counters/essay-text.json", '{"next":50}');
  for (const kind of ["essay", "essay-image", "photo"]) {
    assert.equal((await call(env, "POST", "/api/counters/reserve", JSON.stringify({ kind, count: 1 }), JSONT)).json.error, "counter_missing");
  }
  const res = await run(env);
  assert.equal(res.status, 200);
  assert.equal(res.json.restored, false);
  assert.deepEqual(draftKeys(env), []);
  assert.equal(env.MINT_MEDIA.data.has("activity/2026/photo_0000012.mp4"), false);
  assert.deepEqual(res.json.counters, [
    { kind: "essay", from: null, to: 3, created: true },
    { kind: "essay-image", from: null, to: 1, created: true },
    { kind: "photo", from: null, to: 5, created: true },
  ]);
  const read = async (kind) => JSON.parse(await (await env.MINT_MEDIA.get("counters/" + kind + ".json")).text()).next;
  assert.equal(await read("essay-text"), 50, "không hạ");
  assert.equal(await read("photo"), 5);
  const lines = pure.maintenanceSummaryLines(res.json).map((row) => row.text);
  assert.ok(lines.includes("Đã tạo lại bộ đếm"));
  assert.ok(lines.includes("Đã xóa 1 ảnh hoạt động không có trong danh sách năm 2026, khách vốn không thấy các ảnh này"));
  assert.equal(lines.includes("Đã sửa bộ đếm tên file"), false);
  /* Sau khi tạo lại, cấp số tiếp từ số mới. */
  assert.deepEqual((await call(env, "POST", "/api/counters/reserve", '{"kind":"essay","count":1}', JSONT)).json.stems, ["003"]);
});

test("hàm thuần: mắt khoá cho bài chưa xuất bản, mắt gạch cho bài ẩn, dòng kết quả", () => {
  const info = { ids: ["002"], published: ["001", "002"] };
  assert.equal(pure.essayEyeState("001", info).state, "shown");
  assert.equal(pure.essayEyeState("2", info).state, "hidden");
  assert.equal(pure.essayEyeState("2", info).hidden, true);
  const locked = pure.essayEyeState("003", info);
  assert.equal(locked.state, "locked");
  assert.equal(locked.hidden, false);
  assert.equal(pure.essayEyeState("001", null).state, "locked");
  assert.match(pure.essayEyeSvg(true), /M2\.6 2\.6 L13\.4 13\.4/);
  assert.doesNotMatch(pure.essayEyeSvg(false), /M2\.6 2\.6/);
  assert.deepEqual(pure.essayHideResultLines(true, { ok: true }).map((r) => r.text), ["Đã ẩn bài viết"]);
  assert.deepEqual(pure.essayHideResultLines(false, { ok: true }).map((r) => r.text), ["Đã hiện bài viết"]);
  assert.equal(locked.listLabel, "Chưa xuất bản");
  assert.equal(locked.label, "Bài chưa xuất bản");
  assert.equal(pure.essayHideResultLines(true, { error: "failed" })[0].tone, "warn");
  for (const label of [locked.label, pure.essayEyeState("001", info).label, pure.essayEyeState("002", info).label]) {
    assert.doesNotMatch(label, /[()]/);
  }
});

test("client: bài mới lấy số từ bộ đếm số bài lúc Lưu, không dùng nextId; thiếu bộ đếm báo trong khung busy", async () => {
  const { readFileSync } = await import("node:fs");
  const dir = new URL("../../js/", import.meta.url);
  const essays = readFileSync(new URL("admin-essays.js", dir), "utf8");
  assert.match(essays, /reserve\("essay", 1\)/);
  assert.doesNotMatch(essays, /String\(Number\(indexData\.nextId\) \|\| 1\)\.padStart/);
  assert.match(essays, /await assignRealEssayId\(\);\s*await assignRealPartNames\(\);/);
  const admin = readFileSync(new URL("admin.js", dir), "utf8");
  assert.match(admin, /const COUNTER_MISSING_TEXT = "Mất bộ đếm, hãy chạy Bảo trì\.";/);
  assert.match(admin, /counter_missing\|counter_corrupt/);
});
