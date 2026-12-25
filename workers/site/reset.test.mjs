import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { handleApiRequest } from "./api.js";
import { publishStatus, publishStep, compareCopyKeys } from "./publish.mjs";
import { startReset, startBackup, stepReset, backupStamp, RESET_STATE_KEY } from "./reset.mjs";

/*
 * Reset từng mục + Sao lưu rồi Reset + sửa thứ tự xóa (bài viết, ảnh, xuất bản).
 * (Chỉnh bởi Grok Bot (Coder) — 16/12/2026, Reset)
 */
const require = createRequire(import.meta.url);
const pure = require("../../js/admin-pure.js");

/* Token "t" = linhhvd (full quyền); "u" = lsthuytien (admin thường); "x" = người khác. */
globalThis.fetch = async (url, init) => {
  const auth = String((init && init.headers && init.headers.Authorization) || "");
  const login = auth.endsWith(" x") ? "nguoikhac" : auth.endsWith(" u") ? "lsthuytien" : "linhhvd";
  return { ok: true, json: async () => ({ login }) };
};

function pageOf(keys, { prefix = "", limit = 1000, cursor, startAfter } = {}) {
  const after = cursor || startAfter || "";
  const all = keys.filter((k) => k.startsWith(prefix) && (!after || k > after)).sort();
  const items = all.slice(0, limit);
  const more = all.length > items.length;
  return { items, more, cursor: more ? items[items.length - 1] : undefined };
}

function memoryKv(log) {
  const data = new Map();
  return {
    data,
    async get(k) { return data.has(k) ? data.get(k) : null; },
    async put(k, v) { data.set(k, String(v)); if (log) log.push("kv.put " + k); },
    async delete(k) { data.delete(k); if (log) log.push("kv.delete " + k); },
    async list(opts = {}) {
      const p = pageOf([...data.keys()], opts);
      return { keys: p.items.map((name) => ({ name })), list_complete: !p.more, cursor: p.cursor };
    },
  };
}

function memoryR2(log) {
  const data = new Map();
  const r2 = {
    data,
    beforePut: null,
    async get(k) { return data.get(k) || null; },
    async head(k) { return data.get(k) || null; },
    async put(k, v, o) {
      if (r2.beforePut) await r2.beforePut(k);
      const b = v instanceof ArrayBuffer ? new Uint8Array(v) : v instanceof Uint8Array ? v : new TextEncoder().encode(String(v));
      const made = {
        etag: "e" + data.size,
        size: b.byteLength,
        httpMetadata: o && o.httpMetadata,
        async text() { return new TextDecoder().decode(b); },
        async arrayBuffer() { return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); },
      };
      data.set(k, made);
      if (log) log.push("r2.put " + k);
      return made;
    },
    async delete(k) {
      for (const key of Array.isArray(k) ? k : [k]) {
        data.delete(key);
        if (log) log.push("r2.delete " + key);
      }
    },
    async list(opts = {}) {
      const p = pageOf([...data.keys()], opts);
      return { objects: p.items.map((key) => ({ key })), truncated: p.more, cursor: p.cursor };
    },
  };
  return r2;
}

function makeEnv(log) {
  return { MINT_DATA: memoryKv(log), MINT_MEDIA: memoryR2(log), ADMIN_GITHUB_LOGIN: "linhhvd,lsthuytien", ADMIN_BOT_LOGIN: "linhhvd" };
}

async function call(env, method, path, body, { token = "t", guest = false } = {}) {
  const headers = guest ? {} : { Authorization: "Bearer " + token, "Content-Type": "application/json" };
  const res = await handleApiRequest(new Request("https://x.dev" + path, { method, headers, body }), env, {}, path);
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch (error) { json = null; }
  return { status: res.status, text, json };
}

const r2Text = async (env, key) => {
  const obj = await env.MINT_MEDIA.get(key);
  return obj ? obj.text() : null;
};
const has = (env, key) => env.MINT_MEDIA.data.has(key);
const hasKv = (env, key) => env.MINT_DATA.data.has(key);

/** Đủ 7 mục, Khách + Nháp, R2 + KV, bộ đếm, backup cũ, tiến độ xuất bản. */
async function seedAll(env) {
  const R = env.MINT_MEDIA;
  const K = env.MINT_DATA;
  for (const pre of ["", "draft/"]) {
    await R.put(pre + "site/hero/landscape.webp", "hero");
    await K.put(pre + "site/appearance", "{}");
    await R.put(pre + "intro/media/a.webp", "a");
    await K.put(pre + "intro/about", "chào");
    await R.put(pre + "activity/_years.txt", "2025\n");
    await K.put(pre + "activity/years", "2025\n");
    await R.put(pre + "activity/2025/_list.txt", "photo_0000001.webp\n");
    await R.put(pre + "activity/2025/photo_0000001.webp", "p1");
    await K.put(pre + "activity/2025/list", "photo_0000001.webp\n");
    await K.put(pre + "news/items", "[]");
    await K.put(pre + "schedule/items", "[]");
    await R.put(pre + "essays/_index.json", JSON.stringify({ nextId: 3, ids: ["001", "002"] }));
    await K.put(pre + "essays/index", JSON.stringify({ nextId: 3, ids: ["001", "002"] }));
    await R.put(pre + "essays/001/_meta.json", JSON.stringify({ title: "Một", parts: ["text_0000001.txt"] }));
    await R.put(pre + "essays/001/text_0000001.txt", "Một");
    await K.put(pre + "essays/001/meta", JSON.stringify({ title: "Một", parts: ["text_0000001.txt"] }));
    await K.put(pre + "bot/prompt", "xin chào");
  }
  await R.put("essays/_hidden.json", JSON.stringify({ ids: ["002"] }));
  for (const [kind, next] of [["essay", 3], ["essay-image", 4], ["essay-text", 5], ["photo", 6]]) {
    await R.put("counters/" + kind + ".json", JSON.stringify({ next }));
  }
  await R.put("backup/20260101-000000/r2/site/old.webp", "old");
  await R.put("backup/20260101-000000/manifest.json", "{}");
  await K.put("publish/progress/photos", "{}");
  await K.put("publish/progress/essays", "{}");
}

async function resetAll(env, sections, backup = false) {
  let res = await call(env, "POST", "/api/admin/reset", JSON.stringify({ sections, backup, confirm: "RESET" }));
  for (let i = 0; i < 500 && res.status === 200 && !res.json.done; i += 1) res = await call(env, "POST", "/api/admin/reset/step", "{}");
  return res;
}

const counterNext = async (env, kind) => JSON.parse(await r2Text(env, "counters/" + kind + ".json")).next;

test("reset: chỉ linhhvd; lsthuytien và người khác bị 403, khách 401; thiếu confirm thì 400", async () => {
  const env = makeEnv();
  await seedAll(env);
  for (const token of ["u", "x"]) {
    assert.equal((await call(env, "GET", "/api/admin/reset", undefined, { token })).status, 403, token);
    const post = await call(env, "POST", "/api/admin/reset", JSON.stringify({ sections: ["home"], confirm: "RESET" }), { token });
    assert.equal(post.status, 403, token);
    assert.equal((await call(env, "POST", "/api/admin/reset/step", "{}", { token })).status, 403, token);
  }
  assert.equal((await call(env, "GET", "/api/admin/reset", undefined, { token: "u" })).json.error, "not_full_admin");
  assert.equal((await call(env, "GET", "/api/admin/reset", undefined, { guest: true })).status, 401);
  assert.equal((await call(env, "POST", "/api/admin/reset", JSON.stringify({ sections: ["home"] }))).status, 400);
  assert.equal((await call(env, "POST", "/api/admin/reset", JSON.stringify({ sections: [], confirm: "RESET" }))).status, 400);
  assert.ok(has(env, "site/hero/landscape.webp"), "không xóa gì");
  const ok = await call(env, "GET", "/api/admin/reset");
  assert.equal(ok.status, 200);
  assert.equal(ok.json.running, false);
});

test("reset: chỉ mục được chọn, cả Nháp + Khách, R2 + KV; mục khác và backup/ còn nguyên", async () => {
  const env = makeEnv();
  await seedAll(env);
  const res = await resetAll(env, ["photos"]);
  assert.equal(res.status, 200);
  assert.equal(res.json.done, true);
  for (const key of env.MINT_MEDIA.data.keys()) assert.ok(!/^(draft\/)?activity\//.test(key), key);
  for (const key of env.MINT_DATA.data.keys()) assert.ok(!/^(draft\/)?activity\//.test(key), key);
  assert.equal(await counterNext(env, "photo"), 1);
  assert.equal(await counterNext(env, "essay"), 3);
  assert.equal(await counterNext(env, "essay-image"), 4);
  for (const key of ["site/hero/landscape.webp", "draft/site/hero/landscape.webp", "intro/media/a.webp", "essays/001/text_0000001.txt", "draft/essays/_index.json", "essays/_hidden.json", "backup/20260101-000000/r2/site/old.webp", "backup/20260101-000000/manifest.json"]) {
    assert.ok(has(env, key), key);
  }
  for (const key of ["news/items", "draft/schedule/items", "bot/prompt", "essays/index", "publish/progress/essays"]) assert.ok(hasKv(env, key), key);
  assert.equal(hasKv(env, "publish/progress/photos"), false);
  assert.equal(hasKv(env, RESET_STATE_KEY), false);
  const last = JSON.parse(env.MINT_DATA.data.get("reset/last"));
  assert.deepEqual(last.sections, ["photos"]);
  assert.equal(last.login, "linhhvd");
  assert.equal(last.backup, null);
  assert.equal(last.counts.deleted.photos, 10);
});

test("reset bài viết: index trống nextId 1 ở R2 + KV, bỏ _hidden.json, 3 bộ đếm về 1; còn lại mục khác", async () => {
  const env = makeEnv();
  await seedAll(env);
  const res = await resetAll(env, ["essays", "bot"]);
  assert.equal(res.json.done, true);
  assert.deepEqual(JSON.parse(await r2Text(env, "essays/_index.json")), { nextId: 1, ids: [] });
  assert.deepEqual(JSON.parse(env.MINT_DATA.data.get("essays/index")), { nextId: 1, ids: [] });
  assert.equal(has(env, "essays/_hidden.json"), false);
  assert.deepEqual([...env.MINT_MEDIA.data.keys()].filter((k) => /^(draft\/)?essays\//.test(k)), ["essays/_index.json"]);
  for (const kind of ["essay", "essay-image", "essay-text"]) assert.equal(await counterNext(env, kind), 1, kind);
  assert.equal(await counterNext(env, "photo"), 6);
  assert.equal(hasKv(env, "bot/prompt"), false);
  assert.equal(hasKv(env, "draft/bot/prompt"), false);
  assert.ok(hasKv(env, "news/items"));
  /* Khách đọc được index trống. */
  const guest = await call(env, "GET", "/api/essays/index", undefined, { guest: true });
  assert.deepEqual(JSON.parse(guest.text), { nextId: 1, ids: [] });
  const lines = pure.resetSummaryLines(res.json, { status: 200 });
  assert.equal(lines.length, 2);
  for (const row of lines) assert.doesNotMatch(row.text, /[()]/);
});

async function backupAll(env, sections) {
  let res = await call(env, "POST", "/api/admin/backup", JSON.stringify({ sections, confirm: "BACKUP" }));
  for (let i = 0; i < 800 && res.status === 200 && !res.json.done; i += 1) res = await call(env, "POST", "/api/admin/reset/step", "{}");
  return res;
}
/** Bỏ mọi khoá draft/ để Backup được phép chạy. (Chỉnh bởi Grok Bot (Coder) — 16/12/2026, Backup chặn khi còn nháp) */
async function dropDrafts(env) {
  for (const k of [...env.MINT_MEDIA.data.keys()]) if (k.startsWith("draft/")) env.MINT_MEDIA.data.delete(k);
  for (const k of [...env.MINT_DATA.data.keys()]) if (k.startsWith("draft/")) env.MINT_DATA.data.delete(k);
}
const backupKeys = (env) => [...env.MINT_MEDIA.data.keys()].filter((k) => k.startsWith("backup/")).sort();

test("backup: chỉ linhhvd; mỗi mục một bản backup/{mục}/ chỉ bản Khách, manifest có giờ, số lượng, bộ đếm; chạy theo lô nhỏ", async () => {
  const env = makeEnv();
  await seedAll(env);
  await dropDrafts(env);
  for (const token of ["u", "x"]) assert.equal((await call(env, "POST", "/api/admin/backup", JSON.stringify({ sections: ["home"], confirm: "BACKUP" }), { token })).status, 403);
  assert.equal((await call(env, "POST", "/api/admin/backup", JSON.stringify({ sections: ["home"] }))).status, 400);
  const now = Date.UTC(2026, 11, 15, 22, 5, 9); /* 16/12/2026 05:05:09 GMT+7 */
  assert.equal(backupStamp(now), "20261216-050509");
  let r = await startBackup(env, { sections: ["home", "essays"], login: "linhhvd", now, budget: 5 });
  let rounds = 1;
  while (!r.done && !r.error && rounds < 800) {
    r = await stepReset(env, { now, budget: 5 });
    rounds += 1;
  }
  assert.ok(r.done && !r.failed, JSON.stringify(r));
  assert.ok(rounds > 5, "đã chia nhiều lô");
  assert.ok(has(env, "backup/home/r2/site/hero/landscape.webp"));
  assert.ok(has(env, "backup/home/kv/site/appearance"));
  for (const key of ["essays/001/text_0000001.txt", "essays/_hidden.json"]) assert.ok(has(env, "backup/essays/r2/" + key), key);
  assert.ok(!backupKeys(env).some((k) => k.includes("/draft/")), "không lưu Nháp");
  assert.ok(!backupKeys(env).some((k) => k.startsWith("backup/_tmp/") || k.startsWith("backup/_old/")), "không còn bản tạm");
  const mh = JSON.parse(await r2Text(env, "backup/home/manifest.json"));
  assert.equal(mh.section, "home");
  assert.equal(mh.createdAt, new Date(now).toISOString());
  assert.deepEqual(mh.counts, { r2: 1, kv: 1 });
  const me = JSON.parse(await r2Text(env, "backup/essays/manifest.json"));
  assert.deepEqual(me.counts, { r2: 4, kv: 2 });
  assert.deepEqual(JSON.parse(me.counters.essay), { next: 3 });
  assert.equal(me.counters.photo, undefined);
  assert.ok(r.last.results.home.ok && r.last.results.essays.ok);
  /* Backup không xóa dữ liệu. */
  assert.ok(has(env, "site/hero/landscape.webp") && has(env, "essays/001/text_0000001.txt"));
  const st = await call(env, "GET", "/api/admin/reset");
  assert.equal(st.json.backups.home.at, new Date(now).toISOString());
  assert.equal(st.json.backups.photos, null);
  const lines = pure.dangerSummaryLines(r, { mode: "backup" });
  assert.match(lines[0].text, /^Home: đã sao lưu lúc 16\/12\/2026 05:05, 1 file R2, 1 giá trị KV$/);
  for (const row of lines) assert.doesNotMatch(row.text, /[()]/);
});

test("backup lần 2: thay bản cũ, mỗi mục vẫn chỉ một bản; mục không chọn giữ nguyên", async () => {
  const env = makeEnv();
  await seedAll(env);
  await dropDrafts(env);
  assert.equal((await backupAll(env, ["home", "photos"])).json.done, true);
  const photosBefore = backupKeys(env).filter((k) => k.startsWith("backup/photos/"));
  env.MINT_MEDIA.data.delete("site/hero/landscape.webp");
  await env.MINT_MEDIA.put("site/hero/portrait.webp", "new");
  const again = await backupAll(env, ["home"]);
  assert.equal(again.json.done, true);
  assert.equal(has(env, "backup/home/r2/site/hero/landscape.webp"), false, "bản mới không còn file đã xóa");
  assert.ok(has(env, "backup/home/r2/site/hero/portrait.webp"));
  assert.deepEqual(backupKeys(env).filter((k) => k.startsWith("backup/photos/")), photosBefore);
  const tops = new Set(backupKeys(env).map((k) => k.split("/")[1]));
  assert.deepEqual([...tops].sort(), ["20260101-000000", "home", "photos"]);
});

test("backup lỗi khi ghi bản tạm: bản cũ giữ nguyên, bản tạm được dọn, bỏ khoá", async () => {
  const env = makeEnv();
  await seedAll(env);
  await dropDrafts(env);
  await backupAll(env, ["home"]);
  const before = backupKeys(env);
  await env.MINT_MEDIA.put("site/hero/portrait.webp", "new");
  let n = 0;
  env.MINT_MEDIA.beforePut = async (key) => {
    if (key.startsWith("backup/_tmp/")) {
      n += 1;
      if (n === 2) throw new Error("r2 down");
    }
  };
  const res = await backupAll(env, ["home"]);
  assert.equal(res.json.done, true);
  assert.equal(res.json.failed, true);
  assert.deepEqual(backupKeys(env), before);
  assert.ok(has(env, "backup/home/r2/site/hero/landscape.webp"));
  assert.equal(hasKv(env, RESET_STATE_KEY), false);
  assert.equal(pure.dangerSummaryLines(res.json, { mode: "backup" })[0].text, "Home: sao lưu lỗi, bản cũ giữ nguyên");
  assert.equal((await call(env, "PUT", "/api/news", "[]")).status, 200);
});

test("backup lỗi khi đang thay bản cũ: trả bản cũ về, dọn bản tạm", async () => {
  const env = makeEnv();
  await seedAll(env);
  await dropDrafts(env);
  await backupAll(env, ["home"]);
  const before = backupKeys(env);
  await env.MINT_MEDIA.put("site/hero/portrait.webp", "new");
  let failed = false;
  env.MINT_MEDIA.beforePut = async (key) => {
    if (!failed && key.startsWith("backup/home/")) {
      failed = true;
      throw new Error("r2 down khi thay");
    }
  };
  const res = await backupAll(env, ["home"]);
  assert.equal(res.json.failed, true);
  assert.deepEqual(backupKeys(env), before);
  assert.equal(has(env, "backup/home/r2/site/hero/portrait.webp"), false);
  assert.ok(has(env, "backup/home/manifest.json"));
});

test("đang backup dở: lệnh ghi khác 409; chạy tiếp được", async () => {
  const env = makeEnv();
  await seedAll(env);
  await dropDrafts(env);
  const first = await startBackup(env, { sections: ["essays"], login: "linhhvd", budget: 4 });
  assert.equal(first.done, false);
  assert.equal(first.mode, "backup");
  assert.equal((await call(env, "PUT", "/api/news", "[]")).status, 409);
  assert.equal((await call(env, "POST", "/api/admin/reset", JSON.stringify({ sections: ["home"], confirm: "RESET" }))).status, 409);
  const st = await call(env, "GET", "/api/admin/reset");
  assert.equal(st.json.mode, "backup");
  let step;
  do step = await call(env, "POST", "/api/admin/reset/step", "{}");
  while (step.status === 200 && !step.json.done);
  assert.equal(step.json.failed, false);
  assert.equal((await call(env, "PUT", "/api/news", "[]")).status, 200);
});

test("đang reset dở: mọi lệnh ghi khác 409 reset_running, đọc vẫn được; chạy tiếp được; xong thì ghi lại bình thường", async () => {
  const env = makeEnv();
  await seedAll(env);
  for (let i = 1; i <= 20; i += 1) await env.MINT_DATA.put("news/x" + i, "n");
  const first = await startReset(env, { sections: ["news"], login: "linhhvd", budget: 4 });
  assert.equal(first.done, false);
  assert.equal(first.phase, "delete");
  assert.equal((await call(env, "PUT", "/api/news", "[]")).json.error, "reset_running");
  assert.equal((await call(env, "POST", "/api/maintenance/run", "{}")).status, 409);
  assert.equal((await call(env, "POST", "/api/essays/delete", JSON.stringify({ ids: ["001"] }))).status, 409);
  assert.equal((await call(env, "GET", "/api/photo/years", undefined, { guest: true })).status, 200);
  assert.equal((await call(env, "POST", "/api/admin/reset", JSON.stringify({ sections: ["home"], confirm: "RESET" }))).status, 409);
  const status = await call(env, "GET", "/api/admin/reset");
  assert.equal(status.json.running, true);
  assert.deepEqual(status.json.sections, ["news"]);
  let step;
  do step = await call(env, "POST", "/api/admin/reset/step", "{}");
  while (step.status === 200 && !step.json.done);
  assert.equal(step.json.done, true);
  assert.deepEqual([...env.MINT_DATA.data.keys()].filter((k) => /^(draft\/)?news\//.test(k)), []);
  assert.equal((await call(env, "PUT", "/api/news", "[]")).status, 200);
  assert.equal((await call(env, "POST", "/api/admin/reset/step", "{}")).status, 409);
});

test("backup/ không bị Bỏ bản nháp, Bảo trì, Xuất bản hay Reset cả 7 mục đụng tới", async () => {
  const env = makeEnv();
  await seedAll(env);
  await env.MINT_DATA.put("backup/marker", "kv");
  const before = [...env.MINT_MEDIA.data.keys()].filter((k) => k.startsWith("backup/")).sort();
  const status = await publishStatus(env);
  for (const section of status.sections.filter((s) => s.changed)) {
    let step;
    do step = await publishStep(env, section.id);
    while (!step.done && !step.error);
  }
  await env.MINT_MEDIA.put("draft/activity/2025/photo_0000009.webp", "d");
  let d;
  do d = await call(env, "POST", "/api/maintenance/discard-drafts", "{}");
  while (d.status === 200 && !d.json.done);
  assert.equal((await call(env, "POST", "/api/maintenance/run", "{}")).status, 200);
  assert.equal((await resetAll(env, ["home", "intro", "photos", "news", "schedule", "essays", "bot"])).json.done, true);
  assert.deepEqual([...env.MINT_MEDIA.data.keys()].filter((k) => k.startsWith("backup/")).sort(), before);
  assert.ok(hasKv(env, "backup/marker"));
});

test("xóa bài: một lệnh Worker ghi index Nháp TRƯỚC rồi mới xóa thư mục Nháp; Khách không đổi", async () => {
  const log = [];
  const env = makeEnv(log);
  await seedAll(env);
  await env.MINT_MEDIA.put("draft/essays/002/_meta.json", JSON.stringify({ title: "Hai", parts: [] }));
  log.length = 0;
  const res = await call(env, "POST", "/api/essays/delete", JSON.stringify({ ids: ["1", "002"] }));
  assert.equal(res.status, 200);
  assert.deepEqual(res.json.ids, ["001", "002"]);
  const firstIndex = log.findIndex((row) => row === "r2.put draft/essays/_index.json");
  const firstDelete = log.findIndex((row) => row.includes("delete"));
  assert.ok(firstIndex >= 0 && firstDelete > firstIndex, log.join("\n"));
  assert.deepEqual(JSON.parse(await r2Text(env, "draft/essays/_index.json")).ids, []);
  assert.equal(has(env, "draft/essays/001/text_0000001.txt"), false);
  assert.equal(has(env, "draft/essays/002/_meta.json"), false);
  assert.ok(has(env, "essays/001/text_0000001.txt"), "Khách chỉ dọn khi Xuất bản");
  assert.equal((await call(env, "POST", "/api/essays/delete", JSON.stringify({ ids: [] }))).status, 400);
  assert.equal((await call(env, "POST", "/api/essays/delete", JSON.stringify({ ids: ["1"] }), { guest: true })).status, 401);
});

test("xuất bản: chép media trước, list/meta sau, _years.txt và _index.json cuối", async () => {
  assert.deepEqual(
    ["activity/2025/_list.txt", "activity/_years.txt", "activity/2025/photo_0000002.webp", "activity/2024/_list.txt", "activity/2024/photo_0000001.webp"].sort(compareCopyKeys),
    ["activity/2024/photo_0000001.webp", "activity/2025/photo_0000002.webp", "activity/2024/_list.txt", "activity/2025/_list.txt", "activity/_years.txt"]
  );
  assert.deepEqual(
    ["essays/_index.json", "essays/002/_meta.json", "essays/002/text_0000003.txt", "essays/001/pic_0000001.webp"].sort(compareCopyKeys),
    ["essays/001/pic_0000001.webp", "essays/002/text_0000003.txt", "essays/002/_meta.json", "essays/_index.json"]
  );
  const log = [];
  const env = makeEnv(log);
  await env.MINT_MEDIA.put("draft/activity/_years.txt", "2025\n");
  await env.MINT_MEDIA.put("draft/activity/2025/_list.txt", "photo_0000001.webp\n");
  await env.MINT_MEDIA.put("draft/activity/2025/photo_0000001.webp", "p");
  log.length = 0;
  let step;
  do step = await publishStep(env, "photos");
  while (!step.done && !step.error);
  const puts = log.filter((row) => row.startsWith("r2.put activity/")).map((row) => row.slice(7));
  assert.deepEqual(puts, ["activity/2025/photo_0000001.webp", "activity/2025/_list.txt", "activity/_years.txt"]);
});

test("client: xóa ảnh chạy sau list/_years; xóa bài dùng /essays/delete; menu Admin sau Logout, Danger zone chỉ full quyền", () => {
  const dir = new URL("../../", import.meta.url);
  const admin = readFileSync(new URL("js/admin.js", dir), "utf8");
  assert.match(admin, /if \(file && file\.delete\) \{[\s\S]{0,200}return 2;\s*return 6;/);
  assert.match(admin, /canManageBot,\n/);
  const essays = readFileSync(new URL("js/admin-essays.js", dir), "utf8");
  assert.match(essays, /adminApi\("\/essays\/delete", \{\s*method: "POST"/);
  const html = readFileSync(new URL("index.html", dir), "utf8");
  assert.match(html, /data-admin-auth>Login<\/a><\/li>\s*(<!--[\s\S]*?-->\s*)?<li class="site-nav__admin" data-admin-menu-item hidden>/);
  assert.match(
    html,
    /data-publish-item hidden>[\s\S]*?data-maint-item hidden>[\s\S]*?data-chat-monitor-item hidden>[\s\S]*?data-danger-item hidden><a href="#danger-zone" data-danger-open>Danger zone<\/a>/,
  );
  assert.doesNotMatch(html, /data-reset-item/);
  assert.match(html, /js\/reset-ui\.js\?v=/);
  const ui = readFileSync(new URL("js/reset-ui.js", dir), "utf8");
  assert.match(ui, /item\.hidden = !canWriteAdmin\(s\)/);
  assert.match(ui, /dz\.hidden = !fullAdmin\(s\)/);
  assert.match(ui, /"Bạn có muốn tiếp tục không\?"/);
  assert.match(ui, /input\.checked = false/);
  assert.doesNotMatch(ui, /Sao lưu rồi Reset/);
  for (const label of ["Backup", "Restore", "Reset", "Yes", "No", "Hủy"]) assert.ok(ui.includes('label: "' + label + '"'), label);
  const order = ["home", "intro", "photos", "schedule", "news", "essays", "bot"].map((id) => ui.indexOf('{ id: "' + id + '"'));
  assert.deepEqual([...order].sort((a, b) => a - b), order);
  const strings = ui.match(/"[^"\n]*[À-ỹ][^"\n]*"/g) || [];
  for (const s of strings) {
    if (s.includes("Đang reset (xóa)")) continue;
    assert.doesNotMatch(s, /[()]/, s);
  }
});
test("busy thống nhất: bước có ô trạng thái, một dòng kết quả không bullet, Yes đỏ/xanh, một màu đỏ menu", () => {
  const dir = new URL("../../", import.meta.url);
  const admin = readFileSync(new URL("js/admin.js", dir), "utf8");
  assert.match(admin, /li\.className = "is-pending"/);
  assert.match(admin, /data-admin-busy-summary-single/);
  assert.match(admin, /\|\| busy \|\| eyeToggleRunning\) return/);
  const ui = readFileSync(new URL("js/reset-ui.js", dir), "utf8");
  assert.match(ui, /function dzYesTone\(mode\)/);
  assert.match(ui, /dzTone: dzTone\(mode\)/);
  assert.match(ui, /tone: dzYesTone\(mode\),[\s\S]*data: "data-dz-yes"/);
  assert.doesNotMatch(ui, /label: "Đóng", primary: true/);
  const css = readFileSync(new URL("css/styles.css", dir), "utf8");
  const block = css.slice(css.indexOf("một màu đỏ) */"));
  const colors = new Set((block.slice(0, block.indexOf("/* Busy thống nhất")).match(/#[0-9a-f]{6}/g) || []));
  assert.deepEqual([...colors], ["#e11d48"]);
});

test("busy ba trạng thái: bullet đen, tick xanh, x đỏ, dấu chấm chạy rộng cố định, giảm chuyển động", () => {
  const dir = new URL("../../", import.meta.url);
  const admin = readFileSync(new URL("js/admin.js", dir), "utf8");
  const paint = admin.slice(admin.indexOf("function paintBusySteps"), admin.indexOf("function setBusyProgress"));
  assert.match(paint, /mark\.textContent = "•"/);
  assert.doesNotMatch(paint, /mark\.textContent = "[○…]"|— lỗi/);
  assert.match(paint, /admin-busy__run-dots/);
  const css = readFileSync(new URL("css/styles.css", dir), "utf8");
  const block = css.slice(css.indexOf("Ba trạng thái bước trong khung busy"));
  assert.match(block, /\.admin-busy__run-dots \{[^}]*width: 1\.2em/);
  assert.match(block, /prefers-reduced-motion: reduce\) \{\s*\.admin-busy__run-dots \.is-off \{\s*visibility: visible/);
  assert.match(block, /li\.is-done,[\s\S]*?color: #15803d/);
  assert.match(block, /li\.is-error,[\s\S]*?color: #c62828/);
});

test("busy một bước: không dấu đầu dòng, không đậm, vẫn có dấu chấm chạy; nhiều bước giữ nguyên", () => {
  const dir = new URL("../../", import.meta.url);
  const admin = readFileSync(new URL("js/admin.js", dir), "utf8");
  const paint = admin.slice(admin.indexOf("function paintBusySteps"), admin.indexOf("function setBusyProgress"));
  assert.match(paint, /const single = activeBusySteps\.length === 1/);
  assert.match(paint, /if \(single\) li\.append\(text\);\s*else li\.append\(mark, text\)/);
  assert.match(paint, /if \(!single\) \{\s*mark\.classList\.add\("admin-busy__bullet"\)/);
  assert.match(paint, /admin-busy__run-dots/);
  const css = readFileSync(new URL("css/styles.css", dir), "utf8");
  assert.match(css, /\.admin-busy__steps li\.is-single\.is-active \{\s*font-weight: 400/);
});

/* Backup chặn khi còn bất kỳ nháp nào. (Chỉnh bởi Grok Bot (Coder) — 16/12/2026, Backup chặn khi còn nháp) */
test("backup: còn nháp ở bất kỳ mục nào, kể cả mục không chọn, thì 409 drafts_exist, không tạo bản sao lưu", async () => {
  const env = makeEnv();
  await seedAll(env);
  await dropDrafts(env);
  await env.MINT_DATA.put("draft/news/items", "[]");
  const before = backupKeys(env);
  const res = await call(env, "POST", "/api/admin/backup", JSON.stringify({ sections: ["home"], confirm: "BACKUP" }));
  assert.equal(res.status, 409);
  assert.equal(res.json.error, "drafts_exist");
  assert.equal(res.json.drafts, 1);
  assert.deepEqual(res.json.draftKeys, { r2: 0, kv: 1, total: 1 });
  assert.deepEqual(backupKeys(env), before);
  assert.equal(hasKv(env, RESET_STATE_KEY), false);
  await env.MINT_DATA.delete("draft/news/items");
  await env.MINT_MEDIA.put("draft/odd/unknown.txt", "x");
  const odd = await call(env, "POST", "/api/admin/backup", JSON.stringify({ sections: ["home"], confirm: "BACKUP" }));
  assert.equal(odd.status, 409);
  assert.equal(odd.json.error, "drafts_exist");
  await env.MINT_MEDIA.delete("draft/odd/unknown.txt");
  assert.equal((await backupAll(env, ["home"])).json.done, true);
});

test("reset: vẫn chạy khi còn nháp, xóa cả Nháp lẫn Khách", async () => {
  const env = makeEnv();
  await seedAll(env);
  assert.equal((await resetAll(env, ["home"])).json.done, true);
  assert.equal(has(env, "draft/site/hero/landscape.webp"), false);
});

test("giao diện Backup: một lớp kiểm tra ở Worker, 409 drafts_exist thì báo Xuất bản trước", () => {
  const ui = readFileSync(new URL("../../js/reset-ui.js", import.meta.url), "utf8");
  assert.doesNotMatch(ui, /Kiểm tra bản nháp/);
  assert.doesNotMatch(ui, /checkDraftsBeforeBackup/);
  assert.doesNotMatch(ui, /"\/maintenance"/);
  assert.match(ui, /drafts_exist/);
  assert.match(ui, /"Còn bản nháp chưa xuất bản\. Hãy Xuất bản trước rồi " \+ name \+ " lại\."/);
  assert.match(ui, /Backup chỉ lưu các mục được chọn\./);
  assert.match(ui, /Restore chỉ phục hồi các mục được chọn\./);
  assert.match(ui, /Reset chỉ xóa sạch mục được chọn\./);
  assert.match(ui, /Đang backup các mục được chọn \.\.\./);
});


/* Dấu thời gian Xuất bản và Restore. (Chỉnh bởi Grok Bot (Coder) — 16/12/2026, Restore) */
async function restoreAll(env, sections) {
  let res = await call(env, "POST", "/api/admin/restore", JSON.stringify({ sections, confirm: "RESTORE" }));
  for (let i = 0; i < 800 && res.status === 200 && !res.json.done; i += 1) res = await call(env, "POST", "/api/admin/reset/step", "{}");
  return res;
}

async function publishSection(env, id) {
  let step;
  do step = await publishStep(env, id);
  while (!step.done && !step.error);
}

test("xuất bản ghi publish/last/{mục} ở bản Khách; Reset mục thì xoá; mục khác giữ", async () => {
  const env = makeEnv();
  await seedAll(env);
  await publishSection(env, "news");
  await publishSection(env, "home");
  const at = await env.MINT_DATA.get("publish/last/news");
  assert.ok(at && Number.isFinite(new Date(at).getTime()), String(at));
  assert.ok(hasKv(env, "publish/last/home"));
  await dropDrafts(env);
  assert.equal((await resetAll(env, ["news"])).json.done, true);
  assert.equal(hasKv(env, "publish/last/news"), false);
  assert.ok(hasKv(env, "publish/last/home"));
  const st = await call(env, "GET", "/api/admin/reset");
  assert.equal(st.json.restore, true);
  assert.equal(st.json.live.news, null);
  assert.equal(typeof st.json.live.home, "string");
});

test("backup giữ giờ Xuất bản của bản Khách trong manifest và file; restore chép lại nguyên văn", async () => {
  const env = makeEnv();
  await seedAll(env);
  await dropDrafts(env);
  await env.MINT_DATA.put("publish/last/essays", "2026-12-01T01:02:03.000Z");
  await env.MINT_MEDIA.put("counters/essay.json", '{"next":7,"updatedAt":"x"}');
  assert.equal((await backupAll(env, ["essays"])).json.done, true);
  const m = JSON.parse(await r2Text(env, "backup/essays/manifest.json"));
  assert.equal(m.publishedAt, "2026-12-01T01:02:03.000Z");
  assert.equal(m.counters.essay, '{"next":7,"updatedAt":"x"}');
  assert.equal(await r2Text(env, "backup/essays/kv/publish/last/essays"), "2026-12-01T01:02:03.000Z");
  assert.equal(await r2Text(env, "backup/essays/r2/counters/essay.json"), '{"next":7,"updatedAt":"x"}');
  const st = await call(env, "GET", "/api/admin/reset");
  assert.equal(st.json.backups.essays.publishedAt, "2026-12-01T01:02:03.000Z");
  /* Sau backup: Khách đổi, bộ đếm tăng, giờ Xuất bản mới. */
  await env.MINT_DATA.put("publish/last/essays", "2026-12-10T00:00:00.000Z");
  await env.MINT_MEDIA.put("counters/essay.json", '{"next":40}');
  await env.MINT_MEDIA.put("essays/009/text_0000009.txt", "mới");
  await env.MINT_DATA.put("essays/009/meta", "{}");
  env.MINT_MEDIA.data.delete("essays/001/text_0000001.txt");
  const res = await restoreAll(env, ["essays"]);
  assert.equal(res.status, 200);
  assert.equal(res.json.done, true);
  assert.equal(res.json.failed, false);
  assert.equal(await env.MINT_DATA.get("publish/last/essays"), "2026-12-01T01:02:03.000Z");
  assert.equal(await r2Text(env, "counters/essay.json"), '{"next":7,"updatedAt":"x"}');
  assert.equal(await r2Text(env, "counters/essay-image.json"), JSON.stringify({ next: 4 }));
  assert.equal(has(env, "essays/009/text_0000009.txt"), false);
  assert.equal(hasKv(env, "essays/009/meta"), false);
  assert.equal(await r2Text(env, "essays/001/text_0000001.txt"), "Một");
  assert.ok(has(env, "essays/_hidden.json"));
  assert.equal(hasKv(env, RESET_STATE_KEY), false);
  const lines = pure.dangerSummaryLines(res.json, { mode: "restore" });
  assert.equal(lines.length, 1);
  assert.match(lines[0].text, /^Bài viết: đã ghi đè bằng bản Xuất bản lúc 01\/12\/2026 08:02, 4 file R2, 2 giá trị KV$/);
});

test("restore: bỏ qua bản Nháp trong bản sao lưu cũ, không ghi vào draft/; bản cũ không có giờ Xuất bản thì xoá khoá Khách", async () => {
  const env = makeEnv();
  await seedAll(env);
  await dropDrafts(env);
  const R = env.MINT_MEDIA;
  /* Bản sao lưu kiểu cũ: có draft/, manifest không có publishedAt, chưa có file bộ đếm. */
  await R.put("backup/home/r2/site/hero/landscape.webp", "cũ");
  await R.put("backup/home/r2/draft/site/hero/landscape.webp", "nháp cũ");
  await R.put("backup/home/kv/site/appearance", '{"old":1}');
  await R.put("backup/home/kv/draft/site/appearance", '{"draft":1}');
  await R.put("backup/home/manifest.json", JSON.stringify({ section: "home", createdAt: "2026-12-15T00:00:00.000Z", counts: { r2: 2, kv: 2 }, counters: {}, complete: true }));
  await env.MINT_DATA.put("publish/last/home", "2026-12-16T00:00:00.000Z");
  const st = await call(env, "GET", "/api/admin/reset");
  assert.equal(st.json.backups.home.publishedAt, null);
  const res = await restoreAll(env, ["home"]);
  assert.equal(res.json.done, true);
  assert.equal(await r2Text(env, "site/hero/landscape.webp"), "cũ");
  assert.equal(await env.MINT_DATA.get("site/appearance"), '{"old":1}');
  assert.ok(![...env.MINT_MEDIA.data.keys(), ...env.MINT_DATA.data.keys()].some((k) => k.startsWith("draft/")), "không ghi draft/");
  assert.equal(hasKv(env, "publish/last/home"), false);
  assert.match(pure.dangerSummaryLines(res.json, { mode: "restore" })[0].text, /lúc không rõ/);
});

test("restore: còn nháp ở bất kỳ đâu thì 409 drafts_exist, không đụng gì", async () => {
  const env = makeEnv();
  await seedAll(env);
  await dropDrafts(env);
  assert.equal((await backupAll(env, ["home"])).json.done, true);
  await env.MINT_DATA.put("draft/bot/prompt", "nháp");
  const before = JSON.stringify([[...env.MINT_MEDIA.data.keys()].sort(), [...env.MINT_DATA.data.entries()].sort()]);
  const res = await call(env, "POST", "/api/admin/restore", JSON.stringify({ sections: ["home"], confirm: "RESTORE" }));
  assert.equal(res.status, 409);
  assert.equal(res.json.error, "drafts_exist");
  assert.equal(JSON.stringify([[...env.MINT_MEDIA.data.keys()].sort(), [...env.MINT_DATA.data.entries()].sort()]), before);
});

test("restore: mục không chọn giữ nguyên; mục chưa có bản sao lưu bị từ chối; không còn mục nào thì 409 no_backup", async () => {
  const env = makeEnv();
  await seedAll(env);
  await dropDrafts(env);
  assert.equal((await backupAll(env, ["home", "news"])).json.done, true);
  await env.MINT_MEDIA.put("site/hero/new.webp", "mới");
  await env.MINT_DATA.put("news/items", '["mới"]');
  await env.MINT_DATA.put("bot/prompt", "đổi");
  const snapOther = () => JSON.stringify([...env.MINT_DATA.data.entries()].filter(([k]) => k.startsWith("news/") || k.startsWith("bot/")).sort());
  const before = snapOther();
  const res = await restoreAll(env, ["home", "bot"]);
  assert.equal(res.json.done, true);
  assert.equal(res.json.failed, true);
  assert.equal(res.json.last.results.bot.error, "no_backup");
  assert.equal(has(env, "site/hero/new.webp"), false);
  assert.equal(snapOther(), before, "news không chọn, bot không có bản sao lưu: giữ nguyên");
  const lines = pure.dangerSummaryLines(res.json, { mode: "restore" });
  assert.equal(lines[1].text, "Mint bot: chưa có bản sao lưu đầy đủ, không Restore");
  const none = await call(env, "POST", "/api/admin/restore", JSON.stringify({ sections: ["bot"], confirm: "RESTORE" }));
  assert.equal(none.status, 409);
  assert.equal(none.json.error, "no_backup");
  /* Bản sao lưu dở dang: còn backup/_tmp của mục → từ chối. */
  await env.MINT_MEDIA.put("backup/_tmp/news/manifest.json", "{}");
  const dirty = await call(env, "POST", "/api/admin/restore", JSON.stringify({ sections: ["news"], confirm: "RESTORE" }));
  assert.equal(dirty.json.error, "no_backup");
});

test("restore: khách 401, admin thường 403, thiếu confirm 400; đang có việc dở thì 409 reset_running; chạy theo lô và chạy tiếp được", async () => {
  const env = makeEnv();
  await seedAll(env);
  await dropDrafts(env);
  assert.equal((await backupAll(env, ["essays"])).json.done, true);
  const body = JSON.stringify({ sections: ["essays"], confirm: "RESTORE" });
  assert.equal((await call(env, "POST", "/api/admin/restore", body, { guest: true })).status, 401);
  assert.equal((await call(env, "POST", "/api/admin/restore", body, { token: "u" })).status, 403);
  assert.equal((await call(env, "POST", "/api/admin/restore", JSON.stringify({ sections: ["essays"] }))).status, 400);
  const { startRestore } = await import("./reset.mjs");
  const first = await startRestore(env, { sections: ["essays"], login: "linhhvd", budget: 4 });
  assert.equal(first.done, false);
  assert.equal(first.mode, "restore");
  assert.equal((await call(env, "POST", "/api/admin/restore", body)).json.error, "reset_running");
  assert.equal((await call(env, "PUT", "/api/news", "[]")).status, 409);
  const st = await call(env, "GET", "/api/admin/reset");
  assert.equal(st.json.mode, "restore");
  let step;
  do step = await call(env, "POST", "/api/admin/reset/step", "{}");
  while (step.status === 200 && !step.json.done);
  assert.equal(step.json.mode, "restore");
  assert.equal(await r2Text(env, "essays/001/text_0000001.txt"), "Một");
  assert.deepEqual([...env.MINT_MEDIA.data.keys()].filter((k) => k.startsWith("backup/essays/")).length > 0, true);
});

test("giao diện Restore: so giờ Xuất bản, mục chưa có bản sao lưu thì tắt, Worker cũ thì nút Restore tắt", () => {
  const ui = readFileSync(new URL("../../js/reset-ui.js", import.meta.url), "utf8");
  assert.match(ui, /restoreReady = status\.data\.restore === true/);
  assert.match(ui, /"Restore chưa có trên máy chủ"/);
  assert.match(ui, /"Khách: " \+ times\.live/);
  assert.match(ui, /"Backup: " \+ times\.back/);
  assert.match(ui, /\|\| "không rõ"/);
  assert.match(ui, /input\.disabled = true/);
  assert.match(ui, /"\/admin\/restore", "POST", \{ sections: ids, confirm: "RESTORE" \}/);
  assert.match(ui, /data-dz-run-restore/);
  for (const m of ui.matchAll(/(?:text|label|title): "([^"]*)"/g)) assert.doesNotMatch(m[1], /[()]/);
  const strings = ui.match(/"[^"\n]*[À-ỹ][^"\n]*"/g) || [];
  for (const s of strings) {
    if (s.includes("Đang reset (xóa)")) continue;
    assert.doesNotMatch(s, /[()]/, s);
  }
});

/* Mục Khách đang trống thì không Backup, không Reset. (Chỉnh bởi Grok Bot (Coder) — 16/12/2026, mục trống không Backup, Reset) */
const { sectionLiveEmpty } = await import("./reset.mjs");

async function clearLive(env) {
  for (const k of [...env.MINT_MEDIA.data.keys()]) if (!k.startsWith("draft/") && !k.startsWith("backup/")) env.MINT_MEDIA.data.delete(k);
  for (const k of [...env.MINT_DATA.data.keys()]) if (!k.startsWith("draft/")) env.MINT_DATA.data.delete(k);
}

test("mục trống: định nghĩa theo nội dung thật của bản Khách cho từng mục", async () => {
  const env = makeEnv();
  const all = ["home", "intro", "photos", "schedule", "news", "essays", "bot"];
  for (const id of all) assert.equal(await sectionLiveEmpty(env, id), true, id + " kho trống");
  /* Chỉ bộ đếm, publish/last và Nháp: vẫn trống. */
  await env.MINT_MEDIA.put("counters/photo.json", '{"next":9}');
  await env.MINT_DATA.put("publish/last/photos", "2026-12-16T00:00:00.000Z");
  await env.MINT_MEDIA.put("draft/activity/2025/photo_0000001.webp", "d");
  await env.MINT_DATA.put("draft/news/json", '{"items":[{"a":1}]}');
  for (const id of all) assert.equal(await sectionLiveEmpty(env, id), true, id + " chỉ cấu trúc");
  /* Home: giao diện mặc định vẫn trống; có ảnh hoặc giao diện khác mặc định thì không. */
  await env.MINT_DATA.put("site/appearance.json", '{"logo":"white","nav":"white","slogan":"white"}');
  assert.equal(await sectionLiveEmpty(env, "home"), true);
  await env.MINT_DATA.put("site/appearance.json", '{"logo":"red","nav":"white","slogan":"white"}');
  assert.equal(await sectionLiveEmpty(env, "home"), false);
  await env.MINT_DATA.delete("site/appearance.json");
  await env.MINT_MEDIA.put("site/hero-landscape.webp", "h");
  assert.equal(await sectionLiveEmpty(env, "home"), false);
  /* Intro: chữ trắng trống; có chữ hoặc ảnh thì không. */
  await env.MINT_DATA.put("intro/about", "  \n");
  assert.equal(await sectionLiveEmpty(env, "intro"), true);
  await env.MINT_MEDIA.put("intro/portrait.webp", "p");
  assert.equal(await sectionLiveEmpty(env, "intro"), false);
  /* Photos: năm trống và list rỗng vẫn trống; có năm thì không. */
  await env.MINT_MEDIA.put("activity/_years.txt", "\n");
  await env.MINT_MEDIA.put("activity/2025/_list.txt", "");
  assert.equal(await sectionLiveEmpty(env, "photos"), true);
  await env.MINT_MEDIA.put("activity/_years.txt", "2025\n");
  assert.equal(await sectionLiveEmpty(env, "photos"), false);
  /* Schedule: chỉ tiêu đề thì trống. */
  await env.MINT_DATA.put("schedule/csv", ",Thứ 2,Thứ 3\n,\n");
  assert.equal(await sectionLiveEmpty(env, "schedule"), true);
  await env.MINT_DATA.put("schedule/csv", ",Thứ 2\nSáng,Yoga\n");
  assert.equal(await sectionLiveEmpty(env, "schedule"), false);
  /* News: items rỗng thì trống. */
  await env.MINT_DATA.put("news/json", '{"items":[]}');
  assert.equal(await sectionLiveEmpty(env, "news"), true);
  await env.MINT_DATA.put("news/json", '{"items":[{"title":"Tin"}]}');
  assert.equal(await sectionLiveEmpty(env, "news"), false);
  /* Essays: index không bài và chỉ _hidden.json thì trống. */
  await env.MINT_MEDIA.put("essays/_index.json", '{"nextId":5,"ids":[]}');
  await env.MINT_MEDIA.put("essays/_hidden.json", '{"ids":[]}');
  assert.equal(await sectionLiveEmpty(env, "essays"), true);
  await env.MINT_MEDIA.put("essays/001/text_0000001.txt", "Một");
  assert.equal(await sectionLiveEmpty(env, "essays"), false);
  /* Bot: prompt trắng trống, model không tính. */
  await env.MINT_DATA.put("bot/prompt", " ");
  await env.MINT_DATA.put("bot/model", "gemini-x");
  assert.equal(await sectionLiveEmpty(env, "bot"), true);
  await env.MINT_DATA.put("bot/prompt", "Xin chào");
  assert.equal(await sectionLiveEmpty(env, "bot"), false);
  const st = await call(env, "GET", "/api/admin/reset");
  assert.equal(typeof st.json.liveEmpty, "object");
  assert.equal(st.json.liveEmpty.photos, false);
});

test("backup và reset: bỏ qua mục trống, không còn mục nào thì 409 section_empty; bản sao lưu cũ giữ nguyên", async () => {
  const env = makeEnv();
  await seedAll(env);
  await dropDrafts(env);
  assert.equal((await backupAll(env, ["news"])).json.done, true);
  const newsBackup = backupKeys(env).filter((k) => k.startsWith("backup/news/"));
  await env.MINT_DATA.put("news/json", '{"items":[]}');
  await env.MINT_DATA.delete("news/items");
  const st = await call(env, "GET", "/api/admin/reset");
  assert.equal(st.json.liveEmpty.news, true);
  const b = await call(env, "POST", "/api/admin/backup", JSON.stringify({ sections: ["news"], confirm: "BACKUP" }));
  assert.equal(b.status, 409);
  assert.equal(b.json.error, "section_empty");
  assert.deepEqual(backupKeys(env).filter((k) => k.startsWith("backup/news/")), newsBackup);
  const r = await call(env, "POST", "/api/admin/reset", JSON.stringify({ sections: ["news"], confirm: "RESET" }));
  assert.equal(r.status, 409);
  assert.equal(r.json.error, "section_empty");
  assert.equal(hasKv(env, RESET_STATE_KEY), false);
  assert.equal(pure.dangerSummaryLines(r.json, { status: 409, mode: "reset" })[0].text, "Reset không chạy vì mục đã chọn đang trống.");
  /* Trộn: mục trống bị bỏ qua, mục có dữ liệu vẫn chạy. */
  const mixed = await backupAll(env, ["news", "home"]);
  assert.equal(mixed.json.done, true);
  assert.deepEqual(mixed.json.last.sections, ["home"]);
  assert.deepEqual(backupKeys(env).filter((k) => k.startsWith("backup/news/")), newsBackup);
});

test("giao diện: mục trống tắt ô chọn ở Backup và Reset, Worker cũ thiếu liveEmpty thì giữ như trước", () => {
  const ui = readFileSync(new URL("../../js/reset-ui.js", import.meta.url), "utf8");
  assert.match(ui, /liveEmpty = status\.data\.liveEmpty && typeof status\.data\.liveEmpty === "object" \? status\.data\.liveEmpty : null/);
  assert.match(ui, /const checkEmpty = !restore && Boolean\(liveEmpty\)/);
  assert.match(ui, /liveEmpty\[sec\.id\] === true/);
  assert.match(ui, /"Mục đang trống thì không chọn được\."/);
  assert.match(ui, /el\.checked && !el\.disabled/);
});
