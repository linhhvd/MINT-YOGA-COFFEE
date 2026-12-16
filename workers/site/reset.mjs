/**
 * Danger zone: Backup và Reset từng mục quản lý. Chỉ admin full quyền (ADMIN_BOT_LOGIN), kiểm tra ở api.js.
 * Env gốc, không bọc nháp. Chia bước: mỗi lần gọi làm tối đa BUDGET thao tác rồi trả done=false; client gọi tiếp.
 * Khoá KV reset/state dùng chung cho Backup và Reset: còn khoá thì mọi lệnh ghi khác trả 409; dừng giữa chừng thì gọi tiếp được.
 *
 * Backup: mỗi mục giữ tối đa MỘT bản ở backup/{mục}/ (r2/{khoá}, kv/{khoá}, manifest.json).
 *  Bản mới ghi đủ vào backup/_tmp/{mục}/, có manifest, rồi mới thay bản cũ:
 *  chép bản cũ sang backup/_old/{mục}/ → xóa bản cũ → chép bản tạm sang backup/{mục}/ → xóa tạm và bản giữ.
 *  Lỗi trước khi thay: xóa bản tạm, bản cũ còn nguyên. Lỗi khi thay: trả bản cũ từ backup/_old về, xóa bản tạm.
 *  Lỗi khi dọn sau khi bản mới đã vào chỗ: vẫn tính là thành công.
 *
 * Reset: xóa draft/ → xóa Khách → index bài + bộ đếm {next:1} + dọn publish/progress. Không bao giờ chạm backup/.
 * (Chỉnh bởi Grok Bot (Coder) — 16/12/2026, Danger zone)
 */

import { DRAFT_PREFIX } from "./draft-store.mjs";
import { listDrafts } from "./maintenance.mjs";
import { publishLastKey } from "./publish.mjs";
import { counterKey } from "./counters.mjs";

export const RESET_STATE_KEY = "reset/state";
export const RESET_LAST_KEY = "reset/last";
export const BACKUP_LAST_KEY = "backup/last";
export const RESTORE_LAST_KEY = "restore/last";
export const BACKUP_PREFIX = "backup/";
const TMP_PREFIX = "backup/_tmp/";
const OLD_PREFIX = "backup/_old/";
const BUDGET = 40;
const JSON_TYPE = "application/json; charset=utf-8";

export const RESET_SECTIONS = {
  home: { label: "Home", r2: ["site/"], kv: ["site/"], counters: [] },
  intro: { label: "Lời giới thiệu", r2: ["intro/"], kv: ["intro/"], counters: [] },
  photos: { label: "Ảnh hoạt động", r2: ["activity/"], kv: ["activity/"], counters: ["photo"] },
  schedule: { label: "Lịch học", r2: [], kv: ["schedule/"], counters: [] },
  news: { label: "Thông báo", r2: [], kv: ["news/"], counters: [] },
  essays: { label: "Bài viết", r2: ["essays/"], kv: ["essays/"], counters: ["essay", "essay-image", "essay-text"] },
  bot: { label: "Mint bot", r2: [], kv: ["bot/"], counters: [] },
};
/** Thứ tự trên trang: Home, Lời giới thiệu, Ảnh hoạt động, Lịch học, Thông báo, Bài viết, Mint bot. */
export const RESET_ORDER = ["home", "intro", "photos", "schedule", "news", "essays", "bot"];

/** Giờ VN: 20261216-051530. */
export function backupStamp(now) {
  const d = new Date(Number(now) + 7 * 60 * 60 * 1000);
  const p = (n) => String(n).padStart(2, "0");
  return d.getUTCFullYear() + p(d.getUTCMonth() + 1) + p(d.getUTCDate()) + "-" + p(d.getUTCHours()) + p(d.getUTCMinutes()) + p(d.getUTCSeconds());
}

/**
 * Mục Khách đang trống: xét nội dung thật của bản Khách, không tính Nháp, bộ đếm, publish/last.
 *  - home: không có ảnh hero nào site/hero*.webp và site/appearance.json thiếu hoặc chỉ là mặc định logo/nav/slogan trắng.
 *  - intro: intro/about, intro/message, intro/active đều thiếu hoặc trắng, và không có file nào dưới intro/.
 *  - photos: không có năm nào trong _years.txt hoặc activity/years, không có list năm nào có tên ảnh, không có file ảnh photo_ nào.
 *  - schedule: schedule/csv thiếu, hoặc chỉ có dòng tiêu đề, không có dòng dữ liệu nào có ô.
 *  - news: news/json thiếu, hoặc không có tin nào, mảng rỗng hoặc items rỗng.
 *  - essays: index không có bài nào, và không có file nội dung hay meta nào dưới essays/. essays/_hidden.json không tính.
 *  - bot: bot/prompt thiếu hoặc trắng. Model mặc định không tính.
 * (Chỉnh bởi Grok Bot (Coder) — 16/12/2026, mục trống không Backup, Reset)
 */
async function listAllKeys(env, store, prefix) {
  const out = [];
  let cursor = null;
  let after = "";
  for (let guard = 0; guard < 1000; guard += 1) {
    const page = await listPage(env, store, prefix, { cursor, startAfter: after });
    out.push(...page.keys);
    if (!page.cursor) break;
    if (store === "r2") after = page.keys.length ? page.keys[page.keys.length - 1] : after;
    cursor = page.cursor;
  }
  return out;
}

const blank = (text) => text == null || String(text).trim() === "";
const textLines = (text) => String(text || "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

function parseCsvRows(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  const src = String(text || "");
  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') { cell += '"'; i += 1; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i += 1;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += ch;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

async function r2LiveText(env, key) {
  const obj = await env.MINT_MEDIA.get(key);
  return obj ? await obj.text() : null;
}

export async function sectionLiveEmpty(env, id) {
  const kv = (key) => kvRaw(env, key);
  if (id === "home") {
    if ((await listAllKeys(env, "r2", "site/")).length) return false;
    const app = await kv("site/appearance.json");
    if (blank(app)) return true;
    try {
      const obj = JSON.parse(app);
      const isDefault = obj && typeof obj === "object" && Object.entries(obj).every(([k, v]) => ["logo", "nav", "slogan"].includes(k) && String(v) === "white");
      return Boolean(isDefault);
    } catch (error) {
      return false;
    }
  }
  if (id === "intro") {
    for (const key of ["intro/about", "intro/message", "intro/active"]) if (!blank(await kv(key))) return false;
    return (await listAllKeys(env, "r2", "intro/")).length === 0;
  }
  if (id === "photos") {
    const years = (await r2LiveText(env, "activity/_years.txt")) ?? (await kv("activity/years"));
    if (textLines(years).some((y) => /^\d{4}$/.test(y))) return false;
    const keys = await listAllKeys(env, "r2", "activity/");
    if (keys.some((k) => /^activity\/\d{4}\/photo_/i.test(k))) return false;
    for (const key of keys.filter((k) => /^activity\/\d{4}\/_list\.txt$/.test(k))) {
      if (textLines(await r2LiveText(env, key)).length) return false;
    }
    for (const key of (await listAllKeys(env, "kv", "activity/")).filter((k) => /^activity\/\d{4}\/list$/.test(k))) {
      if (textLines(await kv(key)).length) return false;
    }
    return true;
  }
  if (id === "schedule") {
    const keys = await listAllKeys(env, "kv", "schedule/");
    if (!keys.length) return true;
    for (const key of keys) {
      const csv = await kv(key);
      if (blank(csv)) continue;
      if (key !== "schedule/csv") return false;
      const rows = parseCsvRows(csv);
      if (rows.slice(1).some((row) => row.some((c) => String(c).trim() !== ""))) return false;
    }
    return true;
  }
  if (id === "news") {
    const keys = await listAllKeys(env, "kv", "news/");
    if (!keys.length) return true;
    for (const key of keys) {
      const raw = await kv(key);
      if (blank(raw)) continue;
      if (key !== "news/json") return false;
      try {
        const data = JSON.parse(raw);
        const items = Array.isArray(data) ? data : data && Array.isArray(data.items) ? data.items : null;
        if (items == null || items.length > 0) return false;
      } catch (error) {
        return false;
      }
    }
    return true;
  }
  if (id === "essays") {
    const index = (await r2LiveText(env, "essays/_index.json")) ?? (await kv("essays/index"));
    if (index != null) {
      try {
        const data = JSON.parse(index);
        if (data && Array.isArray(data.ids) && data.ids.length > 0) return false;
      } catch (error) {
        return false;
      }
    }
    const content = (k) => /^essays\/[^/]+\//.test(k) && k !== "essays/_hidden.json";
    if ((await listAllKeys(env, "r2", "essays/")).some(content)) return false;
    if ((await listAllKeys(env, "kv", "essays/")).some(content)) return false;
    return true;
  }
  if (id === "bot") return blank(await kv("bot/prompt"));
  return false;
}

export async function liveEmptyMap(env) {
  const out = {};
  for (const id of RESET_ORDER) out[id] = await sectionLiveEmpty(env, id);
  return out;
}

export function normalizeSections(list) {
  const want = new Set((Array.isArray(list) ? list : []).map(String));
  return RESET_ORDER.filter((id) => want.has(id));
}

export function backupTasks(sections) {
  const tasks = [];
  for (const id of sections) {
    const spec = RESET_SECTIONS[id];
    tasks.push({ kind: "clear", prefix: TMP_PREFIX + id + "/", section: id, phase: "backup" });
    tasks.push({ kind: "clear", prefix: OLD_PREFIX + id + "/", section: id, phase: "backup" });
    /* Backup chỉ lưu bản Khách: bị chặn khi còn bất kỳ nháp nào nên không còn Nháp để lưu.
       (Chỉnh bởi Grok Bot (Coder) — 16/12/2026, Backup chỉ lưu Khách) */
    for (const p of spec.r2) tasks.push({ kind: "copy", from: p, to: TMP_PREFIX + id + "/r2/" + p, store: "r2", section: id, phase: "backup" });
    for (const p of spec.kv) tasks.push({ kind: "copyKv", from: p, to: TMP_PREFIX + id + "/kv/" + p, section: id, phase: "backup" });
    /* Bộ đếm của mục và dấu thời gian Xuất bản cũng lưu thành file, để Restore chỉ việc chép lại nguyên văn.
       (Chỉnh bởi Grok Bot (Coder) — 16/12/2026, Restore) */
    for (const kind of spec.counters) tasks.push({ kind: "copyExact", from: counterKey(kind), to: TMP_PREFIX + id + "/r2/" + counterKey(kind), section: id, phase: "backup" });
    tasks.push({ kind: "copyKvExact", from: publishLastKey(id), to: TMP_PREFIX + id + "/kv/" + publishLastKey(id), section: id, phase: "backup" });
    tasks.push({ kind: "manifest", section: id, phase: "backup" });
    tasks.push({ kind: "copy", from: BACKUP_PREFIX + id + "/", to: OLD_PREFIX + id + "/", store: "r2", section: id, phase: "swap" });
    tasks.push({ kind: "clear", prefix: BACKUP_PREFIX + id + "/", section: id, phase: "swap" });
    tasks.push({ kind: "copy", from: TMP_PREFIX + id + "/", to: BACKUP_PREFIX + id + "/", store: "r2", section: id, phase: "swap" });
    tasks.push({ kind: "installed", section: id, phase: "swap" });
    tasks.push({ kind: "clear", prefix: TMP_PREFIX + id + "/", section: id, phase: "cleanup" });
    tasks.push({ kind: "clear", prefix: OLD_PREFIX + id + "/", section: id, phase: "cleanup" });
  }
  return tasks;
}

export function resetTasks(sections) {
  const tasks = [];
  for (const id of sections) {
    const spec = RESET_SECTIONS[id];
    for (const p of spec.r2) tasks.push({ kind: "delete", store: "r2", prefix: DRAFT_PREFIX + p, section: id });
    for (const p of spec.kv) tasks.push({ kind: "delete", store: "kv", prefix: DRAFT_PREFIX + p, section: id });
  }
  for (const id of sections) {
    const spec = RESET_SECTIONS[id];
    for (const p of spec.r2) tasks.push({ kind: "delete", store: "r2", prefix: p, section: id });
    for (const p of spec.kv) tasks.push({ kind: "delete", store: "kv", prefix: p, section: id });
  }
  tasks.push({ kind: "finalize" });
  return tasks;
}

/**
 * Restore một mục: ghi đè bản Khách đúng bằng những gì trong bản sao lưu, không tạo hay sinh lại gì mới.
 *  1. Xoá khoá Khách của mục: các tiền tố R2 và KV của mục.
 *  2. Chép lại phần Khách của bản sao lưu: backup/{mục}/r2/{tiền tố} → R2, backup/{mục}/kv/{tiền tố} → KV.
 *     Bản sao lưu cũ có thêm backup/{mục}/r2/draft/… và kv/draft/…: bỏ qua, không bao giờ chép vào draft/.
 *  3. Bộ đếm của mục và KV publish/last/{mục}: chép lại nguyên văn file đã lưu; bản sao lưu cũ chưa có file
 *     thì dùng nguyên văn chuỗi trong manifest.json; không có ở cả hai thì xoá khoá Khách cho khớp bản sao lưu.
 * Không dựng lại index, không đặt lại bộ đếm, không ghi giờ hiện tại. Khoá và tiến độ nằm ở reset/state.
 * (Chỉnh bởi Grok Bot (Coder) — 16/12/2026, Restore)
 */
export function restoreTasks(sections) {
  const tasks = [];
  for (const id of sections) {
    const spec = RESET_SECTIONS[id];
    for (const p of spec.r2) tasks.push({ kind: "delete", store: "r2", prefix: p, section: id, phase: "restore" });
    for (const p of spec.kv) tasks.push({ kind: "delete", store: "kv", prefix: p, section: id, phase: "restore" });
    for (const p of spec.r2) tasks.push({ kind: "copy", from: BACKUP_PREFIX + id + "/r2/" + p, to: p, store: "r2", section: id, phase: "restore" });
    for (const p of spec.kv) tasks.push({ kind: "restoreKv", from: BACKUP_PREFIX + id + "/kv/" + p, to: p, section: id, phase: "restore" });
    tasks.push({ kind: "restoreExtras", section: id, phase: "restore" });
  }
  return tasks;
}

async function readJson(env, key) {
  const raw = await env.MINT_DATA.get(key);
  if (raw == null) return null;
  try {
    return JSON.parse(String(raw));
  } catch (error) {
    return null;
  }
}

async function readState(env) {
  const s = await readJson(env, RESET_STATE_KEY);
  return s && Array.isArray(s.tasks) ? s : null;
}

export async function resetRunning(env) {
  if (!env || !env.MINT_DATA) return false;
  return (await env.MINT_DATA.get(RESET_STATE_KEY)) != null;
}

async function readManifest(env, id) {
  const obj = await env.MINT_MEDIA.get(BACKUP_PREFIX + id + "/manifest.json");
  if (!obj) return null;
  try {
    return JSON.parse(await obj.text());
  } catch (error) {
    return null;
  }
}

export async function resetStatus(env) {
  const state = await readState(env);
  const backups = {};
  for (const id of RESET_ORDER) {
    const m = await readManifest(env, id);
    backups[id] = m
      ? { at: m.createdAt || null, stamp: m.stamp || null, counts: m.counts || null, publishedAt: m.publishedAt || null, complete: m.complete === true }
      : null;
  }
  const live = {};
  for (const id of RESET_ORDER) live[id] = await kvRaw(env, publishLastKey(id));
  return {
    running: Boolean(state),
    mode: state ? state.mode : null,
    sections: state ? state.sections : [],
    step: state ? state.t : 0,
    steps: state ? state.tasks.length : 0,
    backups,
    last: await readJson(env, RESET_LAST_KEY),
    lastBackup: await readJson(env, BACKUP_LAST_KEY),
    lastRestore: await readJson(env, RESTORE_LAST_KEY),
    live,
    liveEmpty: await liveEmptyMap(env),
    restore: true,
  };
}

/** Bắt đầu Backup hoặc Reset. Đang có việc dở → 409 reset_running. */
/**
 * Backup bị chặn khi còn bất kỳ khoá draft/ nào, ở R2 hoặc KV, bất kỳ mục nào, kể cả mục không chọn.
 * Liệt kê thẳng mọi khoá draft/ nên không bỏ sót khoá ngoài các mục xuất bản. Cùng quy tắc với Bảo trì.
 * (Chỉnh bởi Grok Bot (Coder) — 16/12/2026, Backup chặn khi còn nháp)
 */
export async function anyDrafts(env) {
  const drafts = await listDrafts(env);
  return { r2: drafts.r2.length, kv: drafts.kv.length, total: drafts.r2.length + drafts.kv.length };
}

export async function startJob(env, mode, opts = {}) {
  const requested = normalizeSections(opts.sections);
  if (!requested.length) return { error: "no_sections" };
  if (await readState(env)) return { error: "reset_running" };
  /* Backup và Reset: mục Khách đang trống thì bỏ qua; không còn mục nào thì 409 section_empty.
     (Chỉnh bởi Grok Bot (Coder) — 16/12/2026, mục trống không Backup, Reset) */
  let sections = requested;
  const skippedEmpty = [];
  if (mode === "backup" || mode === "reset") {
    sections = [];
    for (const id of requested) {
      if (await sectionLiveEmpty(env, id)) skippedEmpty.push(id);
      else sections.push(id);
    }
    if (!sections.length) return { error: "section_empty", sections: [], skippedEmpty };
  }
  if (mode === "backup" || mode === "restore") {
    const drafts = await anyDrafts(env);
    if (drafts.total > 0) return { error: "drafts_exist", drafts: drafts.total, draftKeys: drafts };
  }
  const refused = {};
  let runSections = sections;
  if (mode === "restore") {
    runSections = [];
    for (const id of sections) {
      if (await backupUsable(env, id)) runSections.push(id);
      else refused[id] = { ok: false, error: "no_backup" };
    }
    if (!runSections.length) return { error: "no_backup", sections, results: refused };
  }
  const now = opts.now != null ? Number(opts.now) : Date.now();
  const state = {
    mode,
    sections,
    login: String(opts.login || ""),
    startedAt: new Date(now).toISOString(),
    stamp: backupStamp(now),
    tasks: mode === "backup" ? backupTasks(sections) : mode === "restore" ? restoreTasks(runSections) : resetTasks(sections),
    t: 0,
    cursor: null,
    after: "",
    counts: { deleted: {}, backup: {}, swapStarted: {}, restore: {} },
    results: { ...refused },
  };
  await env.MINT_DATA.put(RESET_STATE_KEY, JSON.stringify(state));
  return stepJob(env, { ...opts, now });
}

export const startReset = (env, opts) => startJob(env, "reset", opts);
export const startBackup = (env, opts) => startJob(env, "backup", opts);
export const startRestore = (env, opts) => startJob(env, "restore", opts);

/** Bản sao lưu dùng được: manifest complete, không có bản tạm hay bản giữ dở dang của mục đó. */
async function backupUsable(env, id) {
  const m = await readManifest(env, id);
  if (!m || m.complete !== true) return false;
  for (const prefix of [TMP_PREFIX + id + "/", OLD_PREFIX + id + "/"]) {
    const page = await listPage(env, "r2", prefix, { limit: 1 });
    if (page.keys.length) return false;
  }
  return true;
}

async function listPage(env, store, prefix, opts) {
  if (store === "r2") {
    const page = await env.MINT_MEDIA.list({ prefix, limit: opts.limit || 1000, cursor: opts.cursor || undefined, startAfter: opts.startAfter || undefined });
    return {
      keys: (page.objects || []).map((o) => o.key).filter((k) => k.startsWith(prefix)),
      cursor: page.truncated ? page.cursor : null,
    };
  }
  const page = await env.MINT_DATA.list({ prefix, limit: opts.limit || 1000, cursor: opts.cursor || undefined });
  return {
    keys: (page.keys || []).map((k) => k.name).filter((k) => k.startsWith(prefix)),
    cursor: page.list_complete === false ? page.cursor : null,
  };
}

async function putChecked(env, key, body, meta) {
  const put = await env.MINT_MEDIA.put(key, body, meta ? { httpMetadata: meta } : undefined);
  if (put === null) throw new Error("backup_put_failed");
}

/** Chép object R2 từ from → to, tiếp tục theo startAfter. */
async function copyR2Some(env, state, task, budget) {
  let used = 0;
  for (;;) {
    const page = await listPage(env, "r2", task.from, { startAfter: state.after });
    used += 1;
    for (const key of page.keys) {
      if (used + 2 > budget) return { used, done: false };
      const obj = await env.MINT_MEDIA.get(key);
      if (obj) {
        await putChecked(env, task.to + key.slice(task.from.length), await obj.arrayBuffer(), obj.httpMetadata);
        if (task.phase === "backup" || task.phase === "restore") {
          const bucket = task.phase === "restore" ? (state.counts.restore ||= {}) : state.counts.backup;
          (bucket[task.section] ||= { r2: 0, kv: 0 }).r2 += 1;
        }
      }
      used += 2;
      state.after = key;
    }
    if (!page.cursor) return { used, done: true };
    if (used >= budget) return { used, done: false };
  }
}

/** Chép giá trị KV của một tiền tố thành object R2 trong bản sao lưu. */
async function copyKvSome(env, state, task, budget) {
  let used = 0;
  for (;;) {
    const page = await listPage(env, "kv", task.from, { cursor: state.cursor });
    used += 1;
    let keys = page.keys;
    if (state.after) keys = keys.filter((k) => k > state.after);
    for (const key of keys) {
      if (used + 2 > budget) return { used, done: false };
      const value = await env.MINT_DATA.get(key);
      if (value != null) {
        await putChecked(env, task.to + key.slice(task.from.length), String(value), { contentType: "text/plain; charset=utf-8" });
        (state.counts.backup[task.section] ||= { r2: 0, kv: 0 }).kv += 1;
      }
      used += 2;
      state.after = key;
    }
    if (!page.cursor) return { used, done: true };
    state.cursor = page.cursor;
    state.after = "";
    if (used >= budget) return { used, done: false };
  }
}

/** Restore: chép object R2 backup/{mục}/kv/{khoá} về KV {khoá}, nguyên văn. */
async function restoreKvSome(env, state, task, budget) {
  let used = 0;
  for (;;) {
    const page = await listPage(env, "r2", task.from, { startAfter: state.after });
    used += 1;
    for (const key of page.keys) {
      if (used + 2 > budget) return { used, done: false };
      const obj = await env.MINT_MEDIA.get(key);
      if (obj) {
        await env.MINT_DATA.put(task.to + key.slice(task.from.length), await obj.text());
        ((state.counts.restore ||= {})[task.section] ||= { r2: 0, kv: 0 }).kv += 1;
      }
      used += 2;
      state.after = key;
    }
    if (!page.cursor) return { used, done: true };
    if (used >= budget) return { used, done: false };
  }
}

/** Backup: chép đúng một object R2, nếu có. */
async function copyExactR2(env, from, to) {
  const obj = await env.MINT_MEDIA.get(from);
  if (obj) await putChecked(env, to, await obj.arrayBuffer(), obj.httpMetadata);
}

/** Backup: chép đúng một giá trị KV thành object R2, nếu có. */
async function copyExactKv(env, from, to) {
  const value = await env.MINT_DATA.get(from);
  if (value != null) await putChecked(env, to, String(value), { contentType: "text/plain; charset=utf-8" });
}

/** Restore: bộ đếm của mục và publish/last/{mục}, chép nguyên văn từ bản sao lưu. */
async function restoreExtras(env, state, id) {
  const m = (await readManifest(env, id)) || {};
  const manifestCounters = m.counters || {};
  for (const kind of RESET_SECTIONS[id].counters) {
    const key = counterKey(kind);
    const file = await env.MINT_MEDIA.get(BACKUP_PREFIX + id + "/r2/" + key);
    if (file) await putChecked(env, key, await file.arrayBuffer(), file.httpMetadata);
    else if (manifestCounters[kind] != null) await putChecked(env, key, String(manifestCounters[kind]), { contentType: JSON_TYPE });
    else await env.MINT_MEDIA.delete(key);
  }
  const pubKey = publishLastKey(id);
  const pubFile = await env.MINT_MEDIA.get(BACKUP_PREFIX + id + "/kv/" + pubKey);
  const pub = pubFile ? await pubFile.text() : m.publishedAt != null ? String(m.publishedAt) : null;
  if (pub != null) await env.MINT_DATA.put(pubKey, pub);
  else await env.MINT_DATA.delete(pubKey);
  const c = (state.counts.restore || {})[id] || { r2: 0, kv: 0 };
  state.results[id] = { ok: true, publishedAt: pub, backupAt: m.createdAt || null, counts: { r2: c.r2, kv: c.kv } };
}

async function kvRaw(env, key) {
  const value = await env.MINT_DATA.get(key);
  return value == null ? null : String(value);
}

async function counterValues(env, id) {
  const out = {};
  for (const kind of RESET_SECTIONS[id].counters) {
    const obj = await env.MINT_MEDIA.get(counterKey(kind));
    out[kind] = obj ? await obj.text() : null;
  }
  return out;
}

async function writeManifest(env, state, id, now) {
  const c = state.counts.backup[id] || { r2: 0, kv: 0 };
  const manifest = {
    section: id,
    label: RESET_SECTIONS[id].label,
    createdAt: new Date(now).toISOString(),
    stamp: state.stamp,
    login: state.login,
    counts: { r2: c.r2, kv: c.kv },
    counters: await counterValues(env, id),
    /* Thời điểm Xuất bản của bản Khách được lưu: chuỗi nguyên văn của publish/last/{mục}, null nếu chưa có. */
    publishedAt: await kvRaw(env, publishLastKey(id)),
    complete: true,
  };
  await putChecked(env, TMP_PREFIX + id + "/manifest.json", JSON.stringify(manifest, null, 2), { contentType: JSON_TYPE });
}

/** Xóa một tiền tố R2: luôn đọc trang đầu. Chỉ dùng cho backup/_tmp, backup/_old, backup/{mục}. */
async function clearSome(env, prefix, budget) {
  let used = 0;
  for (;;) {
    const page = await listPage(env, "r2", prefix, { limit: 500 });
    used += 1;
    if (!page.keys.length) return { used, done: true };
    await env.MINT_MEDIA.delete(page.keys);
    used += 1;
    if (used >= budget) return { used, done: false };
  }
}

async function clearAll(env, prefix) {
  for (let guard = 0; guard < 1000; guard += 1) {
    const res = await clearSome(env, prefix, 1000);
    if (res.done) return;
  }
}

/** Xóa một tiền tố dữ liệu khi Reset. Không bao giờ xóa backup/. */
async function deleteSome(env, state, task, budget) {
  let used = 0;
  for (;;) {
    const page = await listPage(env, task.store, task.prefix, { limit: task.store === "r2" ? 500 : budget });
    used += 1;
    const keys = page.keys.filter((k) => !k.startsWith(BACKUP_PREFIX));
    if (!keys.length) return { used, done: true };
    if (task.store === "r2") {
      await env.MINT_MEDIA.delete(keys);
      used += 1;
    } else {
      for (const key of keys) {
        if (used + 1 > budget) return { used, done: false };
        await env.MINT_DATA.delete(key);
        used += 1;
        state.counts.deleted[task.section] = (state.counts.deleted[task.section] || 0) + 1;
      }
      if (used >= budget) return { used, done: false };
      continue;
    }
    state.counts.deleted[task.section] = (state.counts.deleted[task.section] || 0) + keys.length;
    if (used >= budget) return { used, done: false };
  }
}

async function copyAll(env, from, to) {
  let after = "";
  for (let guard = 0; guard < 100000; guard += 1) {
    const page = await listPage(env, "r2", from, { startAfter: after });
    for (const key of page.keys) {
      const obj = await env.MINT_MEDIA.get(key);
      if (obj) await putChecked(env, to + key.slice(from.length), await obj.arrayBuffer(), obj.httpMetadata);
      after = key;
    }
    if (!page.cursor) return;
  }
}

/** Xử lý lỗi Backup. Trả kết quả cuối nếu kết thúc, null nếu bỏ qua lỗi dọn dẹp. */
async function backupFailed(env, state, task, error, now) {
  const id = task.section;
  if (task.phase === "cleanup") return null;
  if (task.phase === "swap") {
    try {
      await clearAll(env, BACKUP_PREFIX + id + "/");
      await copyAll(env, OLD_PREFIX + id + "/", BACKUP_PREFIX + id + "/");
      await clearAll(env, OLD_PREFIX + id + "/");
    } catch (restoreError) {
      /* Giữ backup/_old để cứu tay; không xóa. */
    }
  }
  try {
    await clearAll(env, TMP_PREFIX + id + "/");
  } catch (cleanupError) {
    /* lần Backup sau sẽ dọn */
  }
  state.results[id] = { ok: false, error: String((error && error.message) || error) };
  for (const other of state.sections) if (!state.results[other]) state.results[other] = { ok: false, skipped: true };
  const last = { at: new Date(now).toISOString(), login: state.login, sections: state.sections, results: state.results, failed: id };
  await env.MINT_DATA.put(BACKUP_LAST_KEY, JSON.stringify(last));
  await env.MINT_DATA.delete(RESET_STATE_KEY);
  return { done: true, mode: "backup", failed: true, last };
}

async function finalizeReset(env, state, now) {
  const at = new Date(now).toISOString();
  for (const id of state.sections) {
    for (const kind of RESET_SECTIONS[id].counters) {
      await env.MINT_MEDIA.put(counterKey(kind), JSON.stringify({ next: 1, updatedAt: at }), { httpMetadata: { contentType: JSON_TYPE } });
    }
    if (id === "essays") {
      const empty = JSON.stringify({ nextId: 1, ids: [] });
      await env.MINT_MEDIA.put("essays/_index.json", empty, { httpMetadata: { contentType: JSON_TYPE } });
      await env.MINT_DATA.put("essays/index", empty);
    }
    await env.MINT_DATA.delete("publish/progress/" + id);
    await env.MINT_DATA.delete(publishLastKey(id));
  }
  const last = { at, login: state.login, sections: state.sections, backup: null, counts: state.counts };
  await env.MINT_DATA.put(RESET_LAST_KEY, JSON.stringify(last));
  await env.MINT_DATA.delete(RESET_STATE_KEY);
  return last;
}

async function finishBackup(env, state, now) {
  const last = { at: new Date(now).toISOString(), login: state.login, sections: state.sections, results: state.results };
  await env.MINT_DATA.put(BACKUP_LAST_KEY, JSON.stringify(last));
  await env.MINT_DATA.delete(RESET_STATE_KEY);
  return { done: true, mode: "backup", failed: false, last };
}

async function finishRestore(env, state, now) {
  const last = { at: new Date(now).toISOString(), login: state.login, sections: state.sections, results: state.results };
  await env.MINT_DATA.put(RESTORE_LAST_KEY, JSON.stringify(last));
  await env.MINT_DATA.delete(RESET_STATE_KEY);
  const failed = state.sections.some((id) => !(state.results[id] && state.results[id].ok));
  return { done: true, mode: "restore", failed, last };
}

/** Làm tiếp một phần. */
export async function stepJob(env, opts = {}) {
  const state = await readState(env);
  if (!state) return { error: "no_reset" };
  const now = opts.now != null ? Number(opts.now) : Date.now();
  const budget = Math.max(4, Number(opts.budget) || BUDGET);
  let used = 0;
  while (state.t < state.tasks.length) {
    const task = state.tasks[state.t];
    let advance = true;
    try {
      if (task.kind === "copy") {
        const res = await copyR2Some(env, state, task, budget - used);
        used += res.used;
        advance = res.done;
      } else if (task.kind === "copyKv") {
        const res = await copyKvSome(env, state, task, budget - used);
        used += res.used;
        advance = res.done;
      } else if (task.kind === "restoreKv") {
        const res = await restoreKvSome(env, state, task, budget - used);
        used += res.used;
        advance = res.done;
      } else if (task.kind === "copyExact") {
        await copyExactR2(env, task.from, task.to);
        used += 2;
      } else if (task.kind === "copyKvExact") {
        await copyExactKv(env, task.from, task.to);
        used += 2;
      } else if (task.kind === "restoreExtras") {
        await restoreExtras(env, state, task.section);
        used += 6;
      } else if (task.kind === "manifest") {
        await writeManifest(env, state, task.section, now);
        used += 2;
      } else if (task.kind === "clear") {
        const res = await clearSome(env, task.prefix, budget - used);
        used += res.used;
        advance = res.done;
      } else if (task.kind === "installed") {
        const m = await readManifest(env, task.section);
        const c = state.counts.backup[task.section] || { r2: 0, kv: 0 };
        state.results[task.section] = { ok: true, at: m ? m.createdAt : new Date(now).toISOString(), counts: c };
      } else if (task.kind === "delete") {
        const res = await deleteSome(env, state, task, budget - used);
        used += res.used;
        advance = res.done;
      } else if (task.kind === "finalize") {
        const last = await finalizeReset(env, state, now);
        return { done: true, mode: "reset", last };
      }
    } catch (error) {
      if (state.mode === "backup") {
        const end = await backupFailed(env, state, task, error, now);
        if (end) return end;
        advance = true;
      } else {
        throw error;
      }
    }
    if (advance) {
      state.t += 1;
      state.cursor = null;
      state.after = "";
    }
    if (!advance || used >= budget) break;
  }
  if (state.t >= state.tasks.length && state.mode === "backup") return finishBackup(env, state, now);
  if (state.t >= state.tasks.length && state.mode === "restore") return finishRestore(env, state, now);
  await env.MINT_DATA.put(RESET_STATE_KEY, JSON.stringify(state));
  const next = state.tasks[state.t];
  return {
    done: false,
    mode: state.mode,
    phase: next ? next.phase || "delete" : null,
    step: state.t,
    steps: state.tasks.length,
    sections: state.sections,
    results: state.results,
  };
}

export const stepReset = stepJob;
