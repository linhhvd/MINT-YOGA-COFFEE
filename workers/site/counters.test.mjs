import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import { handleApiRequest } from "./api.js";
import { publishStatus, publishStep } from "./publish.mjs";
import { reserveNumbers, counterStem, counterMaxes } from "./counters.mjs";

/*
 * Bộ đếm chung + Lưu chỉ ghi phần đổi + quy tắc "có nháp = có thay đổi".
 * (Chỉnh bởi Grok Bot (Coder) — 14/12/2026)
 */
const require = createRequire(import.meta.url);
const pure = require("../../js/admin-pure.js");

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

async function call(env, method, path, body, { type = "text/plain", guest = false } = {}) {
  const headers = guest ? {} : { Authorization: "Bearer t", "Content-Type": type };
  const res = await handleApiRequest(new Request("https://x.dev" + path, { method, headers, body }), env, {}, path);
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch (error) { json = null; }
  return { status: res.status, text, json };
}

const reserve = (env, kind, count) => call(env, "POST", "/api/counters/reserve", JSON.stringify({ kind, count }), { type: "application/json" });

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
].sort();
const draftR2 = (env) => [...env.MINT_MEDIA.data.keys()].filter((k) => k.startsWith("draft/")).sort();
const liveR2 = (env, prefix) => [...env.MINT_MEDIA.data.keys()].filter((k) => k.startsWith(prefix)).sort();
const liveText = (env, key) => env.MINT_MEDIA.data.get(key).text();
const run = (env) => call(env, "POST", "/api/maintenance/run", "{}", { type: "application/json" });

async function seedSite(env) {
  await call(env, "PUT", "/api/photo/years", "2025\n");
  for (const n of ["0001.webp", "0002.webp"]) await call(env, "PUT", "/api/media/photo/2025/" + n, "img-" + n, { type: "image/webp" });
  await call(env, "PUT", "/api/photo/2025/list", "0001.webp\n0002.webp\n");
  await call(env, "PUT", "/api/photo/2025/meta", JSON.stringify({ nextId: 3 }));
  await call(env, "PUT", "/api/media/essay/001/001-van-ban.txt", "Mở bài\n");
  await call(env, "PUT", "/api/media/essay/001/001-anh.webp", "img-old", { type: "image/webp" });
  await call(env, "PUT", "/api/media/essay/001/001-van-ban-1.txt", "Thân bài\n");
  await call(env, "PUT", "/api/essays/001/meta", JSON.stringify({ title: "Một", date: "01/01/2026", parts: ["001-van-ban.txt", "001-anh.webp", "001-van-ban-1.txt"] }), { type: "application/json" });
  await call(env, "PUT", "/api/essays/index", JSON.stringify({ nextId: 2, ids: ["001"] }), { type: "application/json" });
  await publishAll(env);
  assert.deepEqual(draftKeys(env), []);
}

/* —— Bộ đếm —— */

test("bộ đếm: API cần admin, loại lạ 400", async () => {
  const env = makeEnv();
  assert.equal((await call(env, "POST", "/api/counters/reserve", '{"kind":"photo","count":1}', { guest: true })).status, 401);
  assert.equal((await reserve(env, "khac", 1)).status, 400);
});

test("bộ đếm: tăng đơn điệu, giữ N số một lần, tên 5 chữ số", async () => {
  const env = makeEnv();
  const a = await reserve(env, "essay-image", 3);
  assert.equal(a.status, 200);
  assert.deepEqual(a.json.numbers, [1, 2, 3]);
  assert.deepEqual(a.json.stems, ["anh-00001", "anh-00002", "anh-00003"]);
  const b = await reserve(env, "essay-image", 1);
  assert.deepEqual(b.json.numbers, [4]);
  const t = await reserve(env, "essay-text", 2);
  assert.deepEqual(t.json.stems, ["van-ban-00001", "van-ban-00002"]);
  const p = await reserve(env, "photo", 1);
  assert.deepEqual(p.json.stems, ["00001"]);
  assert.equal(counterStem("photo", 125), "00125");
});

test("bộ đếm: khởi tạo trên số lớn nhất hiện có (Khách + nháp, kể cả tên ảnh cũ 4 số)", async () => {
  const env = makeEnv();
  await seedSite(env);
  await call(env, "PUT", "/api/media/photo/2019/0041.jpg", "x", { type: "image/jpeg" }); /* nháp, năm khác */
  env.MINT_MEDIA.data.set("essays/002/anh-00009.gif", env.MINT_MEDIA.data.get("essays/001/001-anh.webp"));
  const p = await reserve(env, "photo", 2);
  assert.deepEqual(p.json.numbers, [42, 43]);
  const e = await reserve(env, "essay-image", 1);
  assert.deepEqual(e.json.numbers, [10]);
  /* Tên khối chữ kiểu cũ (001-van-ban.txt) không thuộc dãy mới → bắt đầu từ 1, không thể trùng tên cũ. */
  const t = await reserve(env, "essay-text", 1);
  assert.deepEqual(t.json.stems, ["van-ban-00001"]);
  assert.deepEqual(counterMaxes(["activity/2026/00030.mp4", "draft/activity/2026/00031.png"]).photo, 31);
});

test("bộ đếm: không bao giờ dùng lại — khác đuôi, khác bài, khác năm, sau khi xoá file và sau Bỏ nháp", async () => {
  const env = makeEnv();
  await seedSite(env);
  const given = new Set();
  const take = async (kind, count) => {
    const r = await reserve(env, kind, count);
    for (const n of r.json.numbers) {
      assert.equal(given.has(kind + n), false, "cấp lại " + kind + " " + n);
      given.add(kind + n);
    }
    return r.json;
  };
  const a = await take("essay-image", 1);
  await call(env, "PUT", "/api/media/essay/001/" + a.stems[0] + ".jpg", "x", { type: "image/jpeg" });
  await call(env, "DELETE", "/api/media/essay/001/" + a.stems[0] + ".jpg");
  const b = await take("essay-image", 1); /* bài khác, đuôi khác */
  await call(env, "PUT", "/api/media/essay/002/" + b.stems[0] + ".mp4", "x", { type: "video/mp4" });
  const p1 = await take("photo", 1);
  await call(env, "PUT", "/api/media/photo/2025/" + p1.stems[0] + ".webp", "x", { type: "image/webp" });
  const discard = async () => {
    let r;
    do r = await call(env, "POST", "/api/maintenance/discard-drafts", "{}", { type: "application/json" });
    while (r.json && r.json.done === false);
  };
  await discard();
  assert.deepEqual(draftKeys(env), []);
  assert.ok(env.MINT_MEDIA.data.has("counters/photo.json"), "bộ đếm nằm ngoài draft/, Bỏ nháp không xoá");
  await take("photo", 1); /* năm khác vẫn số mới */
  await take("essay-image", 2);
  await take("essay-text", 1);
  await take("essay-text", 1);
  assert.equal(given.size, 8);
});

test("bộ đếm: etag lệch (lần cấp song song) → đọc lại, không trùng số", async () => {
  const env = makeEnv();
  await reserveNumbers(env, "photo", 1);
  let raced = false;
  env.MINT_MEDIA.beforePut = async (key) => {
    if (key !== "counters/photo.json" || raced) return;
    raced = true;
    env.MINT_MEDIA.beforePut = null;
    await reserveNumbers(env, "photo", 5); /* chen giữa get và put */
  };
  const mine = await reserveNumbers(env, "photo", 1);
  assert.ok(raced);
  assert.deepEqual(mine.numbers, [7]);
});

test("bảo trì: bộ đếm thấp hơn file lớn nhất → sửa thẳng Khách, Xuất bản không sáng", async () => {
  const env = makeEnv();
  await seedSite(env);
  await env.MINT_MEDIA.put("counters/photo.json", '{"next":1}');
  const res = await run(env);
  assert.equal(res.status, 200);
  assert.deepEqual(res.json.counters, [{ kind: "photo", from: 1, to: 3 }]);
  assert.deepEqual(draftKeys(env), []);
  assert.equal((await publishStatus(env)).dirty, false);
  assert.equal(JSON.parse(await liveText(env, "counters/photo.json")).next, 3);
  const again = await run(env);
  assert.deepEqual(again.json.counters, []);
  assert.equal(again.json.liveChanges, 0);
});

/* —— Lưu chỉ ghi phần đổi —— */

test("hàm thuần: tên tạm, đổi tên theo bộ đếm, kế hoạch Lưu chỉ phần đổi", () => {
  const t1 = pure.tempPartName(1, ".txt");
  const i1 = pure.tempPartName(2, ".gif");
  assert.equal(pure.isTempPartName(t1), true);
  assert.equal(pure.isTempPartName("001-van-ban.txt"), false);
  const draft = {
    parts: ["001-van-ban.txt", t1, "001-van-ban-1.txt", i1],
    baselineParts: ["001-van-ban.txt", "001-anh.webp", "001-van-ban-1.txt"],
    texts: { "001-van-ban.txt": "A", "001-van-ban-1.txt": "B sửa", [t1]: "mới" },
    loadedTexts: { "001-van-ban.txt": "A", "001-van-ban-1.txt": "B" },
    pendingImages: { [i1]: { bytes: new Uint8Array([1]) } },
  };
  assert.deepEqual(pure.tempPartCounts(draft.parts), { "essay-text": 1, "essay-image": 1 });
  const map = pure.counterNameMap(draft.parts, { "essay-text": ["van-ban-00007"], "essay-image": ["anh-00012"] });
  assert.deepEqual(map, { [t1]: "van-ban-00007.txt", [i1]: "anh-00012.gif" });
  const renamed = pure.applyPartRenames(draft, map);
  assert.deepEqual(renamed.parts, ["001-van-ban.txt", "van-ban-00007.txt", "001-van-ban-1.txt", "anh-00012.gif"]);
  const plan = pure.essaySavePlan(renamed);
  assert.deepEqual(plan.writeTexts, ["van-ban-00007.txt", "001-van-ban-1.txt"]);
  assert.deepEqual(plan.writeImages, ["anh-00012.gif"]);
  assert.deepEqual(plan.removed, ["001-anh.webp"]);
  assert.throws(() => pure.counterNameMap([t1], {}));
  /* Worker cũ: tên kiểu cũ tránh cả tên đã xoá trong phiên. */
  assert.equal(pure.legacyPartName("001-anh", ".webp", new Set(["001-anh.webp", "001-anh-1.webp"])), "001-anh-2.webp");
});

test("Lưu bài chỉ ghi phần đổi → xuất bản đúng, không file mồ côi, không thiếu file; bảo trì sạch", async () => {
  const env = makeEnv();
  await seedSite(env);
  /* Mở bài như client: nạp chữ đang có. */
  const loaded = { "001-van-ban.txt": "Mở bài", "001-van-ban-1.txt": "Thân bài" };
  const tNew = pure.tempPartName(1, ".txt");
  const iNew = pure.tempPartName(2, ".webp");
  let draft = {
    parts: ["001-van-ban.txt", iNew, "001-van-ban-1.txt", tNew], /* chèn ảnh mới + xoá ảnh cũ = thay ảnh */
    baselineParts: ["001-van-ban.txt", "001-anh.webp", "001-van-ban-1.txt"],
    texts: { ...loaded, "001-van-ban-1.txt": "Thân bài đã sửa", [tNew]: "Kết bài" },
    loadedTexts: { ...loaded },
    pendingImages: { [iNew]: { bytes: "img-new", contentType: "image/webp" } },
  };
  const counts = pure.tempPartCounts(draft.parts);
  const stems = {};
  for (const kind of Object.keys(counts)) if (counts[kind]) stems[kind] = (await reserve(env, kind, counts[kind])).json.stems;
  draft = pure.applyPartRenames(draft, pure.counterNameMap(draft.parts, stems));
  const plan = pure.essaySavePlan(draft);
  for (const name of plan.writeTexts) await call(env, "PUT", "/api/media/essay/001/" + name, draft.texts[name] + "\n");
  for (const name of plan.writeImages) await call(env, "PUT", "/api/media/essay/001/" + name, draft.pendingImages[name].bytes, { type: "image/webp" });
  await call(env, "PUT", "/api/essays/001/meta", JSON.stringify({ title: "Một", date: "01/01/2026", parts: draft.parts }), { type: "application/json" });
  for (const name of plan.removed) await call(env, "DELETE", "/api/media/essay/001/" + name);

  /* Chỉ file đổi có bản nháp; khối không đổi vẫn trỏ về file Khách. */
  const r2Drafts = draftR2(env).filter((k) => k.startsWith("draft/essays/"));
  assert.deepEqual(r2Drafts, ["draft/essays/001/001-van-ban-1.txt", "draft/essays/001/_meta.json", "draft/essays/001/anh-00001.webp", "draft/essays/001/van-ban-00001.txt"]);
  const status = await publishStatus(env);
  assert.deepEqual(status.sections.filter((s) => s.changed).map((s) => s.id), ["essays"]);

  await publishAll(env);
  assert.deepEqual(draftKeys(env), []);
  assert.deepEqual(liveR2(env, "essays/001/"), ["essays/001/001-van-ban-1.txt", "essays/001/001-van-ban.txt", "essays/001/_meta.json", "essays/001/anh-00001.webp", "essays/001/van-ban-00001.txt"]);
  assert.equal(await liveText(env, "essays/001/001-van-ban.txt"), "Mở bài\n");
  assert.equal(await liveText(env, "essays/001/001-van-ban-1.txt"), "Thân bài đã sửa\n");
  const meta = JSON.parse(await liveText(env, "essays/001/_meta.json"));
  for (const name of meta.parts) assert.ok(env.MINT_MEDIA.data.has("essays/001/" + name), "thiếu " + name);

  const m = await run(env);
  assert.equal(m.status, 200);
  assert.equal(m.json.liveChanges, 0);
  assert.equal(m.json.restored, false);
  assert.deepEqual(m.json.counters, []);
  assert.deepEqual(draftKeys(env), []);
  assert.equal((await publishStatus(env)).dirty, false);
});

test("Lưu ảnh hoạt động chỉ ghi list + ảnh mới; xuất bản dọn ảnh bỏ khỏi list; bảo trì sạch", async () => {
  const env = makeEnv();
  await seedSite(env);
  const r = await reserve(env, "photo", 2);
  assert.deepEqual(r.json.stems, ["00003", "00004"]);
  await call(env, "PUT", "/api/media/photo/2025/00003.webp", "a", { type: "image/webp" });
  await call(env, "PUT", "/api/media/photo/2026/00004.png", "b", { type: "image/png" });
  await call(env, "PUT", "/api/photo/2025/list", "0002.webp\n00003.webp\n"); /* bỏ 0001 */
  await call(env, "PUT", "/api/photo/2025/meta", JSON.stringify({ nextId: 4 }));
  await call(env, "PUT", "/api/photo/2026/list", "00004.png\n");
  await call(env, "PUT", "/api/photo/2026/meta", JSON.stringify({ nextId: 5 }));
  await call(env, "PUT", "/api/photo/years", "2026\n2025\n");
  const r2Drafts = draftR2(env).filter((k) => k.startsWith("draft/activity/") && !/_list|_meta|_years/.test(k));
  assert.deepEqual(r2Drafts, ["draft/activity/2025/00003.webp", "draft/activity/2026/00004.png"]);
  await publishAll(env);
  assert.deepEqual(draftKeys(env), []);
  assert.deepEqual(liveR2(env, "activity/2025/").filter((k) => !k.includes("/_")), ["activity/2025/00003.webp", "activity/2025/0002.webp"]);
  assert.ok(env.MINT_MEDIA.data.has("activity/2026/00004.png"));
  const m = await run(env);
  assert.equal(m.json.liveChanges, 0);
  assert.deepEqual(m.json.photos.restored, []);
  assert.deepEqual(m.json.photos.metaFixed, []);
  assert.equal((await publishStatus(env)).dirty, false);
  assert.deepEqual((await reserve(env, "photo", 1)).json.numbers, [5]);
});

/* —— Quy tắc B: nút Xuất bản, nhãn mục, hỏi Bỏ nháp cùng một nguồn —— */

test("quy tắc B: có khoá nháp ⇔ nút sáng ⇔ nhãn mục ⇔ bảo trì hỏi bỏ nháp; sửa rồi trả lại vẫn sáng", async () => {
  const env = makeEnv();
  await seedSite(env);
  const agree = async (expectSections) => {
    const pub = await publishStatus(env);
    const maint = (await call(env, "GET", "/api/maintenance")).json;
    const changed = pub.sections.filter((s) => s.changed).map((s) => s.id);
    assert.deepEqual(changed, expectSections);
    assert.equal(pub.dirty, expectSections.length > 0);
    assert.deepEqual(maint.sections, expectSections);
    assert.equal(maint.drafts > 0, expectSections.length > 0);
    const runRes = await run(env);
    assert.equal(runRes.status, expectSections.length ? 409 : 200);
  };
  await agree([]);
  /* Sửa rồi trả lại đúng nội dung cũ: vẫn có khoá nháp → vẫn sáng (chấp nhận). */
  await call(env, "PUT", "/api/media/essay/001/001-van-ban.txt", "Đổi\n");
  await call(env, "PUT", "/api/media/essay/001/001-van-ban.txt", "Mở bài\n");
  await agree(["essays"]);
  await publishAll(env);
  await agree([]);
  /* Bộ đếm cấp số không bật Xuất bản. */
  await reserve(env, "photo", 3);
  await agree([]);
});
