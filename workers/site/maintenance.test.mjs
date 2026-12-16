import assert from "node:assert/strict";
import test from "node:test";
import { handleApiRequest } from "./api.js";
import { publishStatus, publishStep } from "./publish.mjs";

/* Bảo trì chạy tay (14/12/2026): API + xuất bản với KV/R2 giả trong bộ nhớ. */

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

async function call(env, method, path, body, { type = "text/plain", guest = false } = {}) {
  const headers = guest ? {} : { Authorization: "Bearer t", "Content-Type": type };
  const res = await handleApiRequest(new Request("https://x.dev" + path, { method, headers, body }), env, {}, path);
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch (error) { json = null; }
  return { status: res.status, text, json };
}

async function publishAll(env) {
  const status = await publishStatus(env);
  for (const section of status.sections.filter((s) => s.changed)) {
    let step;
    do step = await publishStep(env, section.id);
    while (!step.done);
  }
}

const draftKeys = (env) => [
  ...[...env.MINT_MEDIA.data.keys()].filter((k) => k.startsWith("draft/")),
  ...[...env.MINT_DATA.data.keys()].filter((k) => k.startsWith("draft/")),
];

/** Bản Khách chuẩn: 1 năm ảnh, 1 bài, 1 thông báo — đi qua API nháp rồi xuất bản. */
async function seedSite(env) {
  await call(env, "PUT", "/api/photo/years", "2025\n");
  for (const n of ["photo_0000001.webp", "photo_0000002.webp"]) await call(env, "PUT", "/api/media/photo/2025/" + n, "img-" + n, { type: "image/webp" });
  await call(env, "PUT", "/api/photo/2025/list", "photo_0000001.webp\nphoto_0000002.webp\n");
  await call(env, "PUT", "/api/media/essay/001/001-van-ban.txt", "Body 001\n");
  await call(env, "PUT", "/api/essays/001/meta", JSON.stringify({ title: "Một", date: "01/01/2026", parts: ["001-van-ban.txt"] }), { type: "application/json" });
  await call(env, "PUT", "/api/essays/index", JSON.stringify({ nextId: 2, ids: ["001"] }), { type: "application/json" });
  await call(env, "PUT", "/api/news", '{"items":[]}', { type: "application/json" });
  await publishAll(env);
  /* Bộ đếm như Worker đã cấp 2 số ảnh (Bảo trì không phải sửa gì). */
  await env.MINT_MEDIA.put("counters/photo.json", '{"next":3}');
  /* Đủ 4 bộ đếm (15/12/2026): số bài 001 đã cấp; bài 001 chưa có khối đánh số. */
  await env.MINT_MEDIA.put("counters/essay.json", '{"next":2}');
  await env.MINT_MEDIA.put("counters/essay-image.json", '{"next":1}');
  await env.MINT_MEDIA.put("counters/essay-text.json", '{"next":1}');
  assert.deepEqual(draftKeys(env), []);
  assert.equal((await publishStatus(env)).dirty, false);
}

const run = (env) => call(env, "POST", "/api/maintenance/run", "{}", { type: "application/json" });

test("API bảo trì cần đăng nhập admin", async () => {
  const env = makeEnv();
  assert.equal((await call(env, "GET", "/api/maintenance", undefined, { guest: true })).status, 401);
  assert.equal((await call(env, "POST", "/api/maintenance/run", "{}", { guest: true })).status, 401);
  assert.equal((await call(env, "POST", "/api/maintenance/discard-drafts", "{}", { guest: true })).status, 401);
});

test("bản Khách sạch: không phát hiện lỗi, không nháp, Xuất bản không sáng, lưu lần bảo trì", async () => {
  const env = makeEnv();
  await seedSite(env);
  const res = await run(env);
  assert.equal(res.status, 200);
  assert.equal(res.json.restored, false);
  assert.equal(res.json.liveChanges, 0);
  assert.deepEqual(res.json.essays.leftoverMeta, []);
  assert.deepEqual(res.json.essays.restored, []);
  assert.deepEqual(res.json.essays.notFound, []);
  assert.deepEqual(res.json.photos.restored, []);
  assert.deepEqual(draftKeys(env), []);
  assert.equal((await publishStatus(env)).dirty, false);
  assert.equal(env.MINT_DATA.data.get("maintenance/last"), res.json.at);
  const pub = await call(env, "GET", "/api/publish");
  assert.equal(pub.json.lastMaintenance, res.json.at);
  assert.equal((await call(env, "GET", "/api/maintenance")).json.last, res.json.at);
});

test("còn nháp: GET báo nháp theo mục, run trả 409 không đụng gì; bỏ nháp rồi bảo trì", async () => {
  const env = makeEnv();
  await seedSite(env);
  await call(env, "PUT", "/api/news", '{"items":[{"t":"mới"}]}', { type: "application/json" });
  await call(env, "PUT", "/api/media/photo/2025/photo_0000003.webp", "img-3", { type: "image/webp" });
  /* Tiến độ xuất bản dở cũng bị bỏ. */
  await env.MINT_DATA.put("publish/progress/photos", JSON.stringify({ keys: ["activity/2025/photo_0000003.webp"], index: 0 }));
  const status = await call(env, "GET", "/api/maintenance");
  assert.equal(status.json.drafts, 2);
  assert.deepEqual(status.json.sections, ["photos", "news"]);
  const liveBefore = [...env.MINT_MEDIA.data.keys()].filter((k) => !k.startsWith("draft/")).sort();
  const blocked = await run(env);
  assert.equal(blocked.status, 409);
  assert.equal(blocked.json.error, "draft_exists");
  assert.equal(draftKeys(env).length, 2);
  assert.equal(env.MINT_DATA.data.has("maintenance/last"), false);
  const discard = await call(env, "POST", "/api/maintenance/discard-drafts", "{}", { type: "application/json" });
  assert.deepEqual(discard.json, { deleted: 2, done: true });
  assert.deepEqual(draftKeys(env), []);
  assert.equal(env.MINT_DATA.data.has("publish/progress/photos"), false);
  assert.equal(env.MINT_DATA.data.get("news/json"), '{"items":[]}');
  assert.deepEqual([...env.MINT_MEDIA.data.keys()].filter((k) => !k.startsWith("draft/")).sort(), liveBefore);
  assert.equal((await publishStatus(env)).dirty, false);
  const ok = await run(env);
  assert.equal(ok.status, 200);
  assert.equal(ok.json.restored, false);
});

test("bỏ nháp theo lô: nhiều khoá thì done=false, gọi tiếp tới hết", async () => {
  const env = makeEnv();
  for (let i = 0; i < 450; i += 1) await env.MINT_MEDIA.put("draft/activity/2025/" + String(i).padStart(4, "0") + ".webp", "x");
  const a = await call(env, "POST", "/api/maintenance/discard-drafts", "{}", { type: "application/json" });
  assert.deepEqual(a.json, { deleted: 400, done: false });
  const b = await call(env, "POST", "/api/maintenance/discard-drafts", "{}", { type: "application/json" });
  assert.deepEqual(b.json, { deleted: 50, done: true });
  assert.deepEqual(draftKeys(env), []);
});

test("chỉ meta sót + not found: xoá trên Khách, không tạo nháp, Xuất bản không sáng", async () => {
  const env = makeEnv();
  await seedSite(env);
  await env.MINT_DATA.put("essays/002/meta", JSON.stringify({ title: "Ma", date: "01/01/2026", parts: ["002-van-ban.txt"] }));
  await env.MINT_MEDIA.put("essays/003/_meta.json", JSON.stringify({ title: "Ma 3", date: "", parts: [] }));
  /* Not found: bài 001 trỏ tới ảnh không còn. */
  await env.MINT_MEDIA.put("essays/001/_meta.json", JSON.stringify({ title: "Một", date: "01/01/2026", parts: ["001-van-ban.txt", "001-anh.webp"] }));
  await env.MINT_DATA.put("essays/001/meta", JSON.stringify({ title: "Một", date: "01/01/2026", parts: ["001-van-ban.txt", "001-anh.webp"] }));
  const before = await publishStatus(env);
  assert.equal(before.dirty, false);
  const res = await run(env);
  assert.equal(res.json.restored, false);
  assert.deepEqual(res.json.essays.leftoverMeta.map((r) => r.id), ["002", "003"]);
  assert.deepEqual(res.json.essays.notFound, [{ id: "001", title: "Một", missing: ["001-anh.webp"] }]);
  assert.equal(env.MINT_DATA.data.has("essays/002/meta"), false);
  assert.equal(env.MINT_MEDIA.data.has("essays/003/_meta.json"), false);
  assert.deepEqual(draftKeys(env), []);
  assert.equal((await publishStatus(env)).dirty, false);
  /* Not found không bị sửa. */
  assert.match(env.MINT_DATA.data.get("essays/001/meta"), /001-anh\.webp/);
});

test("đồng bộ R2/KV trên Khách không làm lệch dấu vân tay (lỗi 3: thiếu ≠ rỗng)", async () => {
  const env = makeEnv();
  await seedSite(env);
  /* R2 list mất, KV còn → chép KV sang R2 trên Khách. */
  env.MINT_MEDIA.data.delete("activity/2025/_list.txt");
  assert.equal((await publishStatus(env)).dirty, false);
  const res = await run(env);
  assert.equal(res.json.restored, false);
  assert.equal(res.json.liveChanges, 1);
  assert.equal(await (await env.MINT_MEDIA.get("activity/2025/_list.txt")).text(), "photo_0000001.webp\nphoto_0000002.webp\n");
  assert.deepEqual(draftKeys(env), []);
  assert.equal((await publishStatus(env)).dirty, false);
  const again = await run(env);
  assert.equal(again.json.liveChanges, 0);
});

test("lạc mẹ: phục hồi vào Nháp, Xuất bản sáng; ảnh photo_ ngoài list bị xóa; xuất bản xong bảo trì lại không còn lỗi", async () => {
  const env = makeEnv();
  await seedSite(env);
  /* Bài 004 còn file + meta nhưng mất khỏi index; bài 006 chỉ còn file. */
  await env.MINT_MEDIA.put("essays/004/004-van-ban.txt", "Bốn\n");
  await env.MINT_MEDIA.put("essays/004/004-anh.webp", "img4");
  await env.MINT_MEDIA.put("essays/004/_meta.json", JSON.stringify({ title: "Bốn", date: "04/04/2026", parts: ["004-anh.webp", "004-van-ban.txt"] }));
  await env.MINT_MEDIA.put("essays/006/006-van-ban.txt", "Sáu\n");
  /* Ảnh lạc năm 2025 (bị xóa, 16/12/2026); năm 2023 có list nhưng không có trong _years.txt (thêm năm vào Nháp). */
  await env.MINT_MEDIA.put("activity/2025/photo_0000007.webp", "img7");
  await env.MINT_MEDIA.put("activity/2023/photo_0000001.webp", "old1");
  await env.MINT_MEDIA.put("activity/2023/_list.txt", "photo_0000001.webp\n");
  const guestBefore = (await call(env, "GET", "/api/essays/index", undefined, { guest: true })).text;

  const res = await run(env);
  assert.equal(res.status, 200);
  assert.equal(res.json.restored, true);
  assert.deepEqual(res.json.essays.restored.map((r) => [r.id, r.kind, r.title, r.blocks]), [
    ["004", "orphan", "Bốn", 2],
    ["006", "orphan", "Chưa có tiêu đề", 1],
  ]);
  assert.deepEqual(res.json.photos.restored.map((r) => [r.year, r.added, r.yearAdded]), [["2023", 0, true]]);
  assert.deepEqual(res.json.photos.deleted, [{ year: "2025", names: ["photo_0000007.webp"] }]);
  assert.equal(env.MINT_MEDIA.data.has("activity/2025/photo_0000007.webp"), false);
  /* Khách chưa thấy gì; admin (nháp) thấy bài phục hồi. */
  assert.equal((await call(env, "GET", "/api/essays/index", undefined, { guest: true })).text, guestBefore);
  assert.deepEqual(JSON.parse((await call(env, "GET", "/api/essays/index")).text).ids, ["001", "004", "006"]);
  const status = await publishStatus(env);
  assert.deepEqual(status.sections.filter((s) => s.changed).map((s) => s.id), ["photos", "essays"]);

  await publishAll(env);
  assert.deepEqual(draftKeys(env), []);
  assert.equal((await publishStatus(env)).dirty, false);
  /* Bản Khách đủ: index, meta R2 = KV, file còn nguyên (xuất bản không xoá như file lạc). */
  const index = JSON.parse((await call(env, "GET", "/api/essays/index", undefined, { guest: true })).text);
  assert.deepEqual(index.ids, ["001", "004", "006"]);
  assert.equal(index.nextId, 7);
  for (const id of ["004", "006"]) {
    const r2 = await (await env.MINT_MEDIA.get("essays/" + id + "/_meta.json")).text();
    assert.equal(env.MINT_DATA.data.get("essays/" + id + "/meta"), r2);
    for (const part of JSON.parse(r2).parts) assert.ok(env.MINT_MEDIA.data.has("essays/" + id + "/" + part), part);
  }
  assert.equal((await call(env, "GET", "/api/photo/years", undefined, { guest: true })).text, "2025\n2023\n");
  assert.equal((await call(env, "GET", "/api/photo/2025/list", undefined, { guest: true })).text, "photo_0000001.webp\nphoto_0000002.webp\n");
  assert.ok(env.MINT_MEDIA.data.has("activity/2023/photo_0000001.webp"));
  /* Số bài (2) thấp hơn index Nháp vừa phục hồi (004, 006, nextId 7) → 7. Bộ đếm ảnh 3 vẫn đủ. */
  assert.deepEqual(res.json.counters, [{ kind: "essay", from: 2, to: 7, created: false }]);
  assert.equal(JSON.parse(await (await env.MINT_MEDIA.get("counters/photo.json")).text()).next, 3);

  const again = await run(env);
  assert.equal(again.json.restored, false);
  assert.equal(again.json.liveChanges, 0);
  for (const part of ["essays", "photos"]) {
    for (const [key, value] of Object.entries(again.json[part])) {
      if (Array.isArray(value)) assert.deepEqual(value, [], part + "." + key);
    }
  }
  assert.deepEqual(draftKeys(env), []);
  assert.equal((await publishStatus(env)).dirty, false);
});

test("bỏ nháp có ảnh/bài mới up chưa xuất bản: không còn file nháp nào, bản Khách nguyên vẹn", async () => {
  const env = makeEnv();
  await seedSite(env);
  await call(env, "PUT", "/api/media/essay/002/002-van-ban.txt", "Nháp\n");
  await call(env, "PUT", "/api/essays/002/meta", JSON.stringify({ title: "Nháp", date: "01/01/2026", parts: ["002-van-ban.txt"] }), { type: "application/json" });
  await call(env, "PUT", "/api/essays/index", JSON.stringify({ nextId: 3, ids: ["001", "002"] }), { type: "application/json" });
  assert.equal((await publishStatus(env)).dirty, true);
  let step;
  do step = (await call(env, "POST", "/api/maintenance/discard-drafts", "{}", { type: "application/json" })).json;
  while (!step.done);
  assert.equal((await publishStatus(env)).dirty, false);
  const res = await run(env);
  assert.equal(res.json.restored, false);
  assert.deepEqual(JSON.parse((await call(env, "GET", "/api/essays/index")).text).ids, ["001"]);
});

/* Bảo trì theo bước (16/12/2026). */
const phase = (env, p, opts) => call(env, "POST", "/api/maintenance/run", JSON.stringify({ phase: p }), { type: "application/json", ...(opts || {}) });

async function seedOrphans(env) {
  await env.MINT_MEDIA.put("essays/004/004-van-ban.txt", "Bốn\n");
  await env.MINT_MEDIA.put("essays/004/_meta.json", JSON.stringify({ title: "Bốn", date: "04/04/2026", parts: ["004-van-ban.txt"] }));
  await env.MINT_MEDIA.put("activity/2023/photo_0000001.webp", "old1");
  await env.MINT_MEDIA.put("activity/2023/_list.txt", "photo_0000001.webp\n");
}

function snapshot(env) {
  const skip = (k) => k === "maintenance/last" || k === "maintenance/phases";
  const r2 = [...env.MINT_MEDIA.data.keys()].filter((k) => !skip(k)).sort();
  const kv = [...env.MINT_DATA.data.entries()].filter(([k]) => !skip(k)).sort();
  return JSON.stringify({ r2, kv });
}

test("bước bảo trì: mỗi bước trả đúng phase; chạy ba bước cho kết quả như chạy gộp; chạy lại không đổi gì", async () => {
  const a = makeEnv();
  const b = makeEnv();
  await seedSite(a);
  await seedSite(b);
  await seedOrphans(a);
  await seedOrphans(b);
  const combined = await run(a);
  assert.equal(combined.status, 200);
  assert.equal(combined.json.phase, undefined);
  const p = await phase(b, "photos");
  assert.equal(p.status, 200);
  assert.equal(p.json.phase, "photos");
  assert.equal(p.json.phases, true);
  assert.deepEqual(p.json.photos, combined.json.photos);
  const e = await phase(b, "essays");
  assert.equal(e.status, 200);
  assert.equal(e.json.phase, "essays");
  assert.deepEqual(e.json.essays, combined.json.essays);
  const c = await phase(b, "counters");
  assert.equal(c.status, 200);
  assert.equal(c.json.phase, "counters");
  assert.deepEqual(c.json.counters, combined.json.counters);
  assert.deepEqual(draftKeys(b).sort(), draftKeys(a).sort());
  for (const kind of ["photo", "essay", "essay-image", "essay-text"]) {
    const ta = await a.MINT_MEDIA.get("counters/" + kind + ".json");
    const tb = await b.MINT_MEDIA.get("counters/" + kind + ".json");
    assert.equal(tb ? await tb.text() : null, ta ? await ta.text() : null, kind);
  }
  assert.equal(b.MINT_DATA.data.has("maintenance/phases"), false);
  /* Xuất bản phần phục hồi rồi chạy lại ba bước: không ghi thêm gì ngoài dấu thời gian. */
  await publishAll(b);
  assert.deepEqual(draftKeys(b), []);
  const before = snapshot(b);
  for (const id of ["photos", "essays", "counters"]) assert.equal((await phase(b, id)).status, 200);
  assert.equal(snapshot(b), before);
});

test("bước bảo trì: cần đăng nhập, từ chối khi còn nháp hoặc đang Backup/Reset; phase lạ trả 400", async () => {
  const env = makeEnv();
  await seedSite(env);
  assert.equal((await phase(env, "photos", { guest: true })).status, 401);
  assert.equal((await phase(env, "counters", { guest: true })).status, 401);
  const bad = await phase(env, "all");
  assert.equal(bad.status, 400);
  assert.equal(bad.json.error, "unknown_phase");
  await env.MINT_DATA.put("reset/state", JSON.stringify({ mode: "reset" }));
  for (const id of ["photos", "essays", "counters"]) {
    const locked = await phase(env, id);
    assert.equal(locked.status, 409);
    assert.equal(locked.json.error, "reset_running");
  }
  await env.MINT_DATA.delete("reset/state");
  await call(env, "PUT", "/api/news", '{"items":[{"t":"mới"}]}', { type: "application/json" });
  for (const id of ["photos", "essays", "counters"]) {
    const blocked = await phase(env, id);
    assert.equal(blocked.status, 409, id);
    assert.equal(blocked.json.error, "draft_exists", id);
  }
});

test("bước bảo trì: bước ảnh phục hồi vào Nháp thì bước bài và bộ đếm vẫn chạy; nháp khác không có dấu thì chặn", async () => {
  const env = makeEnv();
  await seedSite(env);
  await seedOrphans(env);
  assert.equal((await phase(env, "photos")).status, 200);
  assert.ok(draftKeys(env).length > 0);
  assert.equal((await phase(env, "essays")).status, 200);
  assert.equal((await phase(env, "counters")).status, 200);
  /* Không có dấu: nháp còn lại chặn như bản gộp. */
  const blocked = await phase(env, "essays");
  assert.equal(blocked.status, 409);
  assert.equal(blocked.json.error, "draft_exists");
});

test("bước bộ đếm đọc mới: danh sách Nháp do bước bài phục hồi được tính", async () => {
  const env = makeEnv();
  await seedSite(env);
  await seedOrphans(env);
  assert.equal((await phase(env, "photos")).status, 200);
  assert.equal(JSON.parse(await (await env.MINT_MEDIA.get("counters/essay.json")).text()).next, 2);
  const e = await phase(env, "essays");
  assert.deepEqual(e.json.essays.restored.map((r) => r.id), ["004"]);
  const c = await phase(env, "counters");
  assert.deepEqual(c.json.counters.filter((r) => r.kind === "essay"), [{ kind: "essay", from: 2, to: 5, created: false }]);
  assert.equal(JSON.parse(await (await env.MINT_MEDIA.get("counters/essay.json")).text()).next, 5);
  /* Bộ đếm chỉ tăng: đặt cao hơn thì không hạ. */
  await env.MINT_MEDIA.put("counters/essay.json", '{"next":40}');
  await phase(env, "photos");
  await phase(env, "essays");
  await phase(env, "counters");
  assert.equal(JSON.parse(await (await env.MINT_MEDIA.get("counters/essay.json")).text()).next, 40);
});

test("không phase: chạy gộp như cũ, kết quả không có phase", async () => {
  const env = makeEnv();
  await seedSite(env);
  const res = await run(env);
  assert.equal(res.status, 200);
  assert.equal(res.json.ok, true);
  assert.equal("phase" in res.json, false);
  assert.equal("phases" in res.json, false);
  assert.equal(env.MINT_DATA.data.has("maintenance/phases"), false);
});

test("giao diện Bảo trì: gửi phase, thiếu phase trả về thì coi là Worker cũ đã chạy gộp", async () => {
  const { readFileSync } = await import("node:fs");
  const ui = readFileSync(new URL("../../js/maintenance-ui.js", import.meta.url), "utf8");
  assert.match(ui, /api\("\/maintenance\/run", "POST", \{ phase: phase\.id \}\)/);
  assert.match(ui, /if \(res\.data\.phase !== phase\.id\)/);
  assert.match(ui, /"Bảo trì ảnh hoạt động"/);
  assert.match(ui, /label: "Bảo trì bài viết"/);
  assert.match(ui, /label: "Kiểm tra bộ đếm"/);
});

/* Kết quả Bảo trì: số mục đưa vào Nháp theo mục. (Chỉnh bởi Grok Bot (Coder) — 16/12/2026, kết quả Bảo trì) */
test("draftCounts: chạy sạch trả 0, có phục hồi trả số mục theo mục, bản gộp cũng có", async () => {
  const clean = makeEnv();
  await seedSite(clean);
  for (const id of ["photos", "essays", "counters"]) {
    const res = await phase(clean, id);
    assert.equal(res.status, 200);
    assert.deepEqual(res.json.draftCounts, { photos: 0, essays: 0 }, id);
  }
  const env = makeEnv();
  await seedSite(env);
  await seedOrphans(env);
  const p = await phase(env, "photos");
  const e = await phase(env, "essays");
  assert.equal(p.json.draftCounts.photos, p.json.photos.restored.length);
  assert.equal(e.json.draftCounts.essays, e.json.essays.restored.length);
  assert.ok(p.json.draftCounts.photos + e.json.draftCounts.essays > 0);
  assert.deepEqual((await phase(env, "counters")).json.draftCounts, { photos: 0, essays: 0 });
  const combinedEnv = makeEnv();
  await seedSite(combinedEnv);
  await seedOrphans(combinedEnv);
  const c = await run(combinedEnv);
  assert.equal(c.json.draftCounts.photos, c.json.photos.restored.length);
  assert.equal(c.json.draftCounts.essays, c.json.essays.restored.length);
  assert.ok(c.json.draftCounts.photos + c.json.draftCounts.essays > 0);
});

test("giao diện Bảo trì: kết quả ngay trong khung busy, bước có vấn đề đỏ kèm dòng ngắn", async () => {
  const { readFileSync } = await import("node:fs");
  const ui = readFileSync(new URL("../../js/maintenance-ui.js", import.meta.url), "utf8");
  const admin = readFileSync(new URL("../../js/admin.js", import.meta.url), "utf8");
  assert.match(ui, /showStepsResult\("Bảo trì xong"/);
  assert.match(ui, /showStepsResult\("Bảo trì dừng"/);
  assert.match(admin, /function showBusyStepsResult/);
  /* Không còn khung kết quả riêng, tiêu đề cũ, ghi chú thêm hay nút Xuất bản. */
  for (const gone of [/Bảo trì chưa xong/, /có mục mới trong Nháp/, /không cần làm gì thêm/, /Bước lỗi:/, /Đã xong trước đó:/, /Việc cần làm:/, /label: "Xuất bản"/, /showBusySummary/]) {
    assert.doesNotMatch(ui, gone);
  }
  /* Dòng theo đúng việc code làm. */
  assert.match(ui, /"file ảnh thừa"\) \+ ", đã xóa"/);
  assert.match(ui, /"bài viết mất trong danh sách"\) \+ ", đã đưa vào nháp"/);
  assert.match(ui, /"bộ đếm sai"\) \+ ", đã phục hồi"/);
  assert.match(ui, /"bộ đếm bị mất"\) \+ ", đã phục hồi"/);
  assert.match(ui, /return "Mất mạng, chưa chạy"/);
  assert.match(ui, /return "Máy chủ lỗi, chưa chạy"/);
  /* Không có dấu ngoặc trong chữ hiện trên giao diện. */
  for (const m of ui.matchAll(/(?:text|label|title): "([^"]*)"|showStepsResult\("([^"]*)"/g)) {
    assert.doesNotMatch(m[1] || m[2] || "", /[()]/);
  }
});
