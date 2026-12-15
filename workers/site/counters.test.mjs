import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import { handleApiRequest } from "./api.js";
import { publishStatus, publishStep } from "./publish.mjs";
import { reserveNumbers, counterStem, counterNeeds } from "./counters.mjs";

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
  for (const n of ["photo_0000001.webp", "photo_0000002.webp"]) await call(env, "PUT", "/api/media/photo/2025/" + n, "img-" + n, { type: "image/webp" });
  await call(env, "PUT", "/api/photo/2025/list", "photo_0000001.webp\nphoto_0000002.webp\n");
  await call(env, "PUT", "/api/media/essay/001/text_0000001.txt", "Mở bài\n");
  await call(env, "PUT", "/api/media/essay/001/pic_0000001.webp", "img-old", { type: "image/webp" });
  await call(env, "PUT", "/api/media/essay/001/text_0000002.txt", "Thân bài\n");
  await call(env, "PUT", "/api/essays/001/meta", JSON.stringify({ title: "Một", date: "01/01/2026", parts: ["text_0000001.txt", "pic_0000001.webp", "text_0000002.txt"] }), { type: "application/json" });
  await call(env, "PUT", "/api/essays/index", JSON.stringify({ nextId: 2, ids: ["001"] }), { type: "application/json" });
  await publishAll(env);
  /* Bộ đếm như Worker đã cấp: ảnh hoạt động 2 số, ảnh bài 1, khối chữ bài 2. */
  await env.MINT_MEDIA.put("counters/photo.json", '{"next":3}');
  await env.MINT_MEDIA.put("counters/essay-image.json", '{"next":2}');
  await env.MINT_MEDIA.put("counters/essay-text.json", '{"next":3}');
  await env.MINT_MEDIA.put("counters/essay.json", '{"next":2}');
  assert.deepEqual(draftKeys(env), []);
}

/* Bộ đếm như sau lần Bảo trì đầu trên kho trống: đủ 4 khoá, next=1. (15/12/2026: thiếu khoá thì từ chối) */
async function seedCounters(env) {
  for (const kind of ["essay", "essay-image", "essay-text", "photo"]) await env.MINT_MEDIA.put("counters/" + kind + ".json", '{"next":1}');
}

/* —— Bộ đếm —— */

test("bộ đếm: API cần admin, loại lạ 400", async () => {
  const env = makeEnv();
  assert.equal((await call(env, "POST", "/api/counters/reserve", '{"kind":"photo","count":1}', { guest: true })).status, 401);
  assert.equal((await reserve(env, "khac", 1)).status, 400);
});

test("bộ đếm: tăng đơn điệu, giữ N số một lần, tên 7 chữ số, bắt đầu từ 1 khi bộ đếm mới tạo", async () => {
  const env = makeEnv();
  await seedCounters(env);
  const a = await reserve(env, "essay-image", 3);
  assert.equal(a.status, 200);
  assert.deepEqual(a.json.numbers, [1, 2, 3]);
  assert.deepEqual(a.json.stems, ["pic_0000001", "pic_0000002", "pic_0000003"]);
  const b = await reserve(env, "essay-image", 1);
  assert.deepEqual(b.json.numbers, [4]);
  const t = await reserve(env, "essay-text", 2);
  assert.deepEqual(t.json.stems, ["text_0000001", "text_0000002"]);
  const p = await reserve(env, "photo", 1);
  assert.deepEqual(p.json.stems, ["photo_0000001"]);
  assert.equal(counterStem("photo", 125), "photo_0000125");
  assert.equal(counterStem("essay-image", 42), "pic_0000042");
  assert.equal(counterStem("essay-text", 17), "text_0000017");
  assert.equal(counterStem("photo", 12345678), "photo_12345678");
  /* Số bài: 3 chữ số. */
  const e1 = await reserve(env, "essay", 1);
  assert.deepEqual(e1.json.stems, ["001"]);
  assert.deepEqual((await reserve(env, "essay", 1)).json.stems, ["002"]);
  assert.equal(counterStem("essay", 7), "007");
  assert.equal(counterStem("essay", 1234), "1234");
});

test("bộ đếm: cấp số CHỈ đọc bộ đếm đã lưu, không quét file; thiếu khoá = counter_missing; hỏng = 409", async () => {
  const env = makeEnv();
  await seedSite(env);
  /* File đang có photo_0000041 nhưng bộ đếm đã lưu nói next=3 → cấp 3 (Bảo trì mới là nơi kiểm tra). */
  env.MINT_MEDIA.data.set("activity/2019/photo_0000041.jpg", env.MINT_MEDIA.data.get("activity/2025/photo_0000001.webp"));
  const p = await reserve(env, "photo", 2);
  assert.deepEqual(p.json.numbers, [3, 4]);
  /* Thiếu khoá → từ chối counter_missing, không tự tạo khoá (cả 4 loại). */
  for (const kind of ["essay", "essay-image", "essay-text", "photo"]) {
    const saved = env.MINT_MEDIA.data.get("counters/" + kind + ".json");
    env.MINT_MEDIA.data.delete("counters/" + kind + ".json");
    const e = await reserve(env, kind, 1);
    assert.equal(e.status, 409, kind);
    assert.equal(e.json.error, "counter_missing", kind);
    assert.equal(env.MINT_MEDIA.data.has("counters/" + kind + ".json"), false, kind);
    env.MINT_MEDIA.data.set("counters/" + kind + ".json", saved);
  }
  /* Khoá hỏng → không đoán số, không ghi. */
  env.MINT_MEDIA.data.set("counters/essay-text.json", { ...env.MINT_MEDIA.data.get("counters/photo.json"), async text() { return "{hỏng"; } });
  const t = await reserve(env, "essay-text", 1);
  assert.equal(t.status, 409);
  assert.equal(t.json.error, "counter_corrupt");
  assert.equal(await env.MINT_MEDIA.data.get("counters/essay-text.json").text(), "{hỏng");
  /* Tối đa 200 một lần. */
  const big = await reserve(env, "photo", 999);
  assert.equal(big.json.numbers.length, 200);
  /* Số lớn nhất theo danh sách (không theo khoá file). */
  assert.deepEqual(
    counterNeeds({
      photoLists: ["photo_0000030.mp4\nphoto_0000031.png\n00099.webp\n", null],
      essayMetas: [JSON.stringify({ parts: ["pic_0000007.gif", "text_0000004.txt", "la.webp"] }), "{hỏng"],
      essayIndexes: [JSON.stringify({ nextId: 9, ids: ["003"] }), JSON.stringify({ ids: ["011"] })],
      essayIds: ["004"],
    }),
    { essay: 11, "essay-image": 7, "essay-text": 4, photo: 31 }
  );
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
  await seedCounters(env);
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

test("bảo trì: bộ đếm thiếu/thấp hơn file lớn nhất → sửa thẳng Khách, Xuất bản không sáng", async () => {
  const env = makeEnv();
  await seedSite(env);
  await env.MINT_MEDIA.put("counters/photo.json", '{"next":1}');
  env.MINT_MEDIA.data.delete("counters/essay-text.json"); /* thiếu khoá */
  const res = await run(env);
  assert.equal(res.status, 200);
  assert.deepEqual(res.json.counters, [
    { kind: "essay-text", from: null, to: 3, created: true },
    { kind: "photo", from: 1, to: 3, created: false },
  ]);
  assert.equal(res.json.restored, false);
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
  assert.equal(pure.isTempPartName("text_0000001.txt"), false);
  const draft = {
    parts: ["text_0000001.txt", t1, "text_0000002.txt", i1],
    baselineParts: ["text_0000001.txt", "pic_0000001.webp", "text_0000002.txt"],
    texts: { "text_0000001.txt": "A", "text_0000002.txt": "B sửa", [t1]: "mới" },
    loadedTexts: { "text_0000001.txt": "A", "text_0000002.txt": "B" },
    pendingImages: { [i1]: { bytes: new Uint8Array([1]) } },
  };
  assert.deepEqual(pure.tempPartCounts(draft.parts), { "essay-text": 1, "essay-image": 1 });
  const map = pure.counterNameMap(draft.parts, { "essay-text": ["text_0000007"], "essay-image": ["pic_0000012"] });
  assert.deepEqual(map, { [t1]: "text_0000007.txt", [i1]: "pic_0000012.gif" });
  const renamed = pure.applyPartRenames(draft, map);
  assert.deepEqual(renamed.parts, ["text_0000001.txt", "text_0000007.txt", "text_0000002.txt", "pic_0000012.gif"]);
  const plan = pure.essaySavePlan(renamed);
  assert.deepEqual(plan.writeTexts, ["text_0000007.txt", "text_0000002.txt"]);
  assert.deepEqual(plan.writeImages, ["pic_0000012.gif"]);
  assert.deepEqual(plan.removed, ["pic_0000001.webp"]);
  assert.throws(() => pure.counterNameMap([t1], {}));
  assert.equal(pure.legacyPartName, undefined, "không còn đặt tên kiểu cũ");
});

test("Lưu bài chỉ ghi phần đổi → xuất bản đúng, không file mồ côi, không thiếu file; bảo trì sạch", async () => {
  const env = makeEnv();
  await seedSite(env);
  /* Mở bài như client: nạp chữ đang có. */
  const loaded = { "text_0000001.txt": "Mở bài", "text_0000002.txt": "Thân bài" };
  const tNew = pure.tempPartName(1, ".txt");
  const iNew = pure.tempPartName(2, ".webp");
  let draft = {
    parts: ["text_0000001.txt", iNew, "text_0000002.txt", tNew], /* chèn ảnh mới + xoá ảnh cũ = thay ảnh */
    baselineParts: ["text_0000001.txt", "pic_0000001.webp", "text_0000002.txt"],
    texts: { ...loaded, "text_0000002.txt": "Thân bài đã sửa", [tNew]: "Kết bài" },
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
  assert.deepEqual(r2Drafts, ["draft/essays/001/_meta.json", "draft/essays/001/pic_0000002.webp", "draft/essays/001/text_0000002.txt", "draft/essays/001/text_0000003.txt"]);
  const status = await publishStatus(env);
  assert.deepEqual(status.sections.filter((s) => s.changed).map((s) => s.id), ["essays"]);

  await publishAll(env);
  assert.deepEqual(draftKeys(env), []);
  assert.deepEqual(liveR2(env, "essays/001/"), ["essays/001/_meta.json", "essays/001/pic_0000002.webp", "essays/001/text_0000001.txt", "essays/001/text_0000002.txt", "essays/001/text_0000003.txt"]);
  assert.equal(await liveText(env, "essays/001/text_0000001.txt"), "Mở bài\n");
  assert.equal(await liveText(env, "essays/001/text_0000002.txt"), "Thân bài đã sửa\n");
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
  assert.deepEqual(r.json.stems, ["photo_0000003", "photo_0000004"]);
  await call(env, "PUT", "/api/media/photo/2025/photo_0000003.webp", "a", { type: "image/webp" });
  await call(env, "PUT", "/api/media/photo/2026/photo_0000004.png", "b", { type: "image/png" });
  await call(env, "PUT", "/api/photo/2025/list", "photo_0000002.webp\nphoto_0000003.webp\n"); /* bỏ photo_0000001 */
  await call(env, "PUT", "/api/photo/2026/list", "photo_0000004.png\n");
  await call(env, "PUT", "/api/photo/years", "2026\n2025\n");
  const r2Drafts = draftR2(env).filter((k) => k.startsWith("draft/activity/") && !/_list|_meta|_years/.test(k));
  assert.deepEqual(r2Drafts, ["draft/activity/2025/photo_0000003.webp", "draft/activity/2026/photo_0000004.png"]);
  await publishAll(env);
  assert.deepEqual(draftKeys(env), []);
  assert.deepEqual(liveR2(env, "activity/2025/").filter((k) => !k.includes("/_")), ["activity/2025/photo_0000002.webp", "activity/2025/photo_0000003.webp"]);
  assert.ok(env.MINT_MEDIA.data.has("activity/2026/photo_0000004.png"));
  const m = await run(env);
  assert.equal(m.json.liveChanges, 0);
  assert.deepEqual(m.json.photos.restored, []);
  assert.equal(m.json.photos.metaFixed, undefined, "không còn meta/nextId từng năm");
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
  await call(env, "PUT", "/api/media/essay/001/text_0000001.txt", "Đổi\n");
  await call(env, "PUT", "/api/media/essay/001/text_0000001.txt", "Mở bài\n");
  await agree(["essays"]);
  await publishAll(env);
  await agree([]);
  /* Bộ đếm cấp số không bật Xuất bản. */
  await reserve(env, "photo", 3);
  await agree([]);
});

/* —— Bắt đầu từ bộ dữ liệu trống (Sếp Linh xoá sạch R2 + KV) —— */

test("dữ liệu trống: chưa Bảo trì thì từ chối cấp số; Bảo trì tạo 4 bộ đếm từ 1, không nháp; lưu rồi xuất bản bình thường", async () => {
  const env = makeEnv();
  assert.equal((await publishStatus(env)).dirty, false);
  assert.equal((await reserve(env, "photo", 1)).json.error, "counter_missing");
  const m = await run(env);
  assert.equal(m.status, 200);
  assert.equal(m.json.liveChanges, 4);
  assert.deepEqual(m.json.counters.map((row) => [row.kind, row.from, row.to, row.created]), [
    ["essay", null, 1, true],
    ["essay-image", null, 1, true],
    ["essay-text", null, 1, true],
    ["photo", null, 1, true],
  ]);
  assert.deepEqual([...env.MINT_MEDIA.data.keys()].sort(), ["counters/essay-image.json", "counters/essay-text.json", "counters/essay.json", "counters/photo.json"]);
  assert.deepEqual(draftKeys(env), []);
  const p = await reserve(env, "photo", 2);
  assert.deepEqual(p.json.stems, ["photo_0000001", "photo_0000002"]);
  await call(env, "PUT", "/api/media/photo/2026/photo_0000001.webp", "a", { type: "image/webp" });
  await call(env, "PUT", "/api/media/photo/2026/photo_0000002.mp4", "b", { type: "video/mp4" });
  await call(env, "PUT", "/api/photo/2026/list", "photo_0000001.webp\nphoto_0000002.mp4\n");
  await call(env, "PUT", "/api/photo/years", "2026\n");
  await publishAll(env);
  assert.deepEqual(draftKeys(env), []);
  const after = await run(env);
  assert.equal(after.json.liveChanges, 0);
  assert.deepEqual(after.json.counters, []);
  assert.equal(JSON.parse(await liveText(env, "counters/photo.json")).next, 3);
});
