/**
 * Bảo trì chạy tay (menu Bảo trì). Chỉ bảo trì bản Khách, và chỉ khi không còn bản nháp.
 * Phục hồi ghi vào Nháp (tiền tố draft/); xoá meta sót và đồng bộ bản sao R2/KV ghi thẳng Khách.
 * (Chỉnh bởi Grok Bot (Coder) — 14/12/2026, thiết kế bảo trì mới)
 */

import { DRAFT_PREFIX } from "./draft-store.mjs";
import { essayIdFromStorageKey, keptEssayIds } from "./essay-cleanup.mjs";
import { COUNTER_KINDS, counterKey, counterNeeds } from "./counters.mjs";
import { pruneHidden, readHidden } from "./essay-hidden.mjs";
import { planCounterMaintenance, planEssayMaintenance, planPhotoMaintenance } from "./maintenance-plan.mjs";
import { publishStatus } from "./publish.mjs";

/** Lần bảo trì gần nhất (ISO). Không nằm dưới draft/ và không thuộc mục xuất bản nào. */
export const MAINTENANCE_LAST_KEY = "maintenance/last";

const DISCARD_BATCH = 400;

async function listRaw(store, prefix) {
  const keys = [];
  let cursor;
  do {
    const page = await store.list({ prefix, cursor, limit: 1000 });
    for (const row of page.keys || []) {
      if (row && row.name) keys.push(row.name);
    }
    for (const obj of page.objects || []) {
      if (obj && obj.key) keys.push(obj.key);
    }
    const more = page.list_complete === false || page.truncated === true;
    cursor = more ? page.cursor : undefined;
  } while (cursor);
  return keys;
}

async function r2Text(env, key) {
  const obj = await env.MINT_MEDIA.get(key);
  return obj ? await obj.text() : null;
}

async function kvText(env, key) {
  const value = await env.MINT_DATA.get(key);
  return value == null ? null : String(value);
}

export async function listDrafts(env) {
  const r2 = (await listRaw(env.MINT_MEDIA, DRAFT_PREFIX)).filter((key) => key.startsWith(DRAFT_PREFIX));
  const kv = (await listRaw(env.MINT_DATA, DRAFT_PREFIX)).filter((key) => key.startsWith(DRAFT_PREFIX));
  return { r2, kv };
}

export async function lastMaintenance(env) {
  return env.MINT_DATA ? await kvText(env, MAINTENANCE_LAST_KEY) : null;
}

/**
 * { drafts, sections, last }. Cùng nguồn với nút Xuất bản và nhãn từng mục (publishStatus):
 * còn khoá draft/ của mục nào thì mục đó «có thay đổi». (Chỉnh bởi Grok Bot (Coder) — 14/12/2026)
 */
export async function maintenanceStatus(env) {
  const status = await publishStatus(env);
  const changed = status.sections.filter((section) => section.changed);
  return {
    drafts: changed.reduce((sum, section) => sum + (section.draftKeys || 0), 0),
    sections: changed.map((section) => section.id),
    last: await lastMaintenance(env),
  };
}

/** Xoá mọi khoá draft/ (R2 + KV) và tiến độ xuất bản dở. Theo lô; done=false thì gọi tiếp. */
export async function discardDrafts(env, opts = {}) {
  const limit = Number(opts.limit) || DISCARD_BATCH;
  const drafts = await listDrafts(env);
  let deleted = 0;
  for (const key of drafts.r2) {
    if (deleted >= limit) break;
    await env.MINT_MEDIA.delete(key);
    deleted += 1;
  }
  for (const key of drafts.kv) {
    if (deleted >= limit) break;
    await env.MINT_DATA.delete(key);
    deleted += 1;
  }
  const done = deleted >= drafts.r2.length + drafts.kv.length;
  if (done) {
    for (const key of await listRaw(env.MINT_DATA, "publish/progress/")) await env.MINT_DATA.delete(key);
  }
  return { deleted, done };
}

async function photoState(env) {
  const r2Keys = await listRaw(env.MINT_MEDIA, "activity/");
  const kvKeys = await listRaw(env.MINT_DATA, "activity/");
  const r2Set = new Set(r2Keys);
  const kvSet = new Set(kvKeys);
  const r2Get = async (key) => (r2Set.has(key) ? r2Text(env, key) : null);
  const kvGet = async (key) => (kvSet.has(key) ? kvText(env, key) : null);
  const yearsR2 = await r2Get("activity/_years.txt");
  const yearsKv = await kvGet("activity/years");
  const years = new Set();
  for (const text of [yearsR2 != null ? yearsR2 : yearsKv]) {
    for (const line of String(text || "").split(/\r?\n/)) {
      if (/^\d{4}$/.test(line.trim())) years.add(line.trim());
    }
  }
  for (const key of r2Keys) {
    const match = key.match(/^activity\/(\d{4})\//);
    if (match) years.add(match[1]);
  }
  const lists = {};
  for (const year of years) {
    lists[year] = {
      r2: await r2Get("activity/" + year + "/_list.txt"),
      kv: await kvGet("activity/" + year + "/list"),
    };
  }
  /* List Nháp (nếu có): Bảo trì không xóa ảnh mà Nháp còn nhắc tới. (Chỉnh bởi Grok Bot (Coder) — 16/12/2026) */
  const draftLists = {};
  for (const key of await listRaw(env.MINT_MEDIA, DRAFT_PREFIX + "activity/")) {
    const match = key.match(/^draft\/activity\/(\d{4})\/_list\.txt$/);
    if (match) draftLists[match[1]] = await r2Text(env, key);
  }
  return { yearsR2, yearsKv, r2Keys, kvKeys, lists, draftLists };
}

async function essayState(env, today) {
  const r2Keys = await listRaw(env.MINT_MEDIA, "essays/");
  const kvKeys = await listRaw(env.MINT_DATA, "essays/");
  const r2Set = new Set(r2Keys);
  const kvSet = new Set(kvKeys);
  const indexR2 = r2Set.has("essays/_index.json") ? await r2Text(env, "essays/_index.json") : null;
  const indexKv = kvSet.has("essays/index") ? await kvText(env, "essays/index") : null;
  const metaR2 = {};
  const metaKv = {};
  for (const key of r2Keys) {
    const id = essayIdFromStorageKey(key);
    if (id && key === "essays/" + id + "/_meta.json") metaR2[id] = await r2Text(env, key);
  }
  for (const key of kvKeys) {
    const id = essayIdFromStorageKey(key);
    if (id && key === "essays/" + id + "/meta") metaKv[id] = await kvText(env, key);
  }
  return { indexR2, indexKv, r2Keys, kvKeys, metaR2, metaKv, today };
}

async function applyPlan(env, plan) {
  for (const key of plan.live.deleteR2) await env.MINT_MEDIA.delete(key);
  for (const key of plan.live.deleteKv) await env.MINT_DATA.delete(key);
  for (const row of plan.live.putR2) {
    await env.MINT_MEDIA.put(row.key, row.body, { httpMetadata: { contentType: row.contentType } });
  }
  for (const row of plan.live.putKv) await env.MINT_DATA.put(row.key, row.body);
  /* Phục hồi: ghi Nháp cả R2 lẫn KV (như photoTextPut ở nháp). */
  for (const row of plan.draft) {
    await env.MINT_MEDIA.put(DRAFT_PREFIX + row.r2Key, row.body, { httpMetadata: { contentType: row.contentType } });
    await env.MINT_DATA.put(DRAFT_PREFIX + row.kvKey, row.body);
  }
  return plan.live.deleteR2.length + plan.live.deleteKv.length + plan.live.putR2.length + plan.live.putKv.length;
}

/**
 * Đầu vào bộ đếm từ danh sách, không quét file.
 *  - Khách: list ảnh từng năm (R2 + KV), meta bài (R2 + KV), index (R2 + KV, gồm nextId), id bài ẩn, id thư mục có meta.
 *  - Nháp: Bảo trì chỉ chạy khi không còn nháp, nên Nháp = những gì chính lần này vừa phục hồi (plan.draft):
 *    list ảnh, meta, index phục hồi.
 * (Chỉnh bởi Grok Bot (Coder) — 15/12/2026)
 */
async function counterStateFromLists(env, photoState0, essayState0, photoPlan, essayPlan, hidden0) {
  const photoLists = [];
  for (const row of Object.values(photoState0.lists || {})) photoLists.push(row.r2, row.kv);
  const essayMetas = [...Object.values(essayState0.metaR2 || {}), ...Object.values(essayState0.metaKv || {})];
  const essayIndexes = [essayState0.indexR2, essayState0.indexKv];
  const essayIds = [...(hidden0.ids || []), ...Object.keys(essayState0.metaR2 || {}), ...Object.keys(essayState0.metaKv || {})];
  const drafts = [...photoPlan.draft, ...(essayPlan.skipped ? [] : essayPlan.draft)];
  for (const row of drafts) {
    const key = String(row.r2Key || "");
    if (/^activity\/\d{4}\/_list\.txt$/.test(key)) photoLists.push(row.body);
    else if (/^essays\/\d+\/_meta\.json$/.test(key)) essayMetas.push(row.body);
    else if (key === "essays/_index.json") essayIndexes.push(row.body);
  }
  const counters = {};
  for (const kind of COUNTER_KINDS) {
    const obj = await env.MINT_MEDIA.get(counterKey(kind));
    counters[kind] = obj ? await obj.text() : null;
  }
  return { counters, needs: counterNeeds({ photoLists, essayMetas, essayIndexes, essayIds }) };
}

/**
 * Đầu vào bộ đếm cho bước «Kiểm tra bộ đếm» chạy riêng: ĐỌC MỚI lúc gọi, không dùng ảnh chụp của bước trước.
 *  - Khách: list ảnh từng năm (R2 + KV), meta bài (R2 + KV), index (R2 + KV, gồm nextId), id bài ẩn, id thư mục có meta.
 *  - Nháp: list ảnh, meta bài, index đang nằm dưới draft/ (ví dụ do bước ảnh hoặc bước bài vừa phục hồi, hoặc bản nháp khác).
 * Không quét file media. (Chỉnh bởi Grok Bot (Coder) — 16/12/2026, Bảo trì theo bước)
 */
async function freshCounterState(env) {
  const photos = await photoState(env);
  const essays = await essayState(env, null);
  const hidden = await readHidden(env);
  const photoLists = [];
  for (const row of Object.values(photos.lists || {})) photoLists.push(row.r2, row.kv);
  const essayMetas = [...Object.values(essays.metaR2 || {}), ...Object.values(essays.metaKv || {})];
  const essayIndexes = [essays.indexR2, essays.indexKv];
  const essayIds = [...(hidden.ids || []), ...Object.keys(essays.metaR2 || {}), ...Object.keys(essays.metaKv || {})];
  for (const key of await listRaw(env.MINT_MEDIA, DRAFT_PREFIX)) {
    const logical = key.slice(DRAFT_PREFIX.length);
    if (/^activity\/\d{4}\/_list\.txt$/.test(logical)) photoLists.push(await r2Text(env, key));
    else if (/^essays\/\d+\/_meta\.json$/.test(logical)) {
      essayMetas.push(await r2Text(env, key));
      essayIds.push(logical.split("/")[1]);
    }
    else if (logical === "essays/_index.json") essayIndexes.push(await r2Text(env, key));
  }
  for (const key of await listRaw(env.MINT_DATA, DRAFT_PREFIX)) {
    const logical = key.slice(DRAFT_PREFIX.length);
    if (/^activity\/\d{4}\/list$/.test(logical)) photoLists.push(await kvText(env, key));
    else if (/^essays\/\d+\/meta$/.test(logical)) {
      essayMetas.push(await kvText(env, key));
      essayIds.push(logical.split("/")[1]);
    }
    else if (logical === "essays/index") essayIndexes.push(await kvText(env, key));
  }
  const counters = {};
  for (const kind of COUNTER_KINDS) {
    const obj = await env.MINT_MEDIA.get(counterKey(kind));
    counters[kind] = obj ? await obj.text() : null;
  }
  return { counters, needs: counterNeeds({ photoLists, essayMetas, essayIndexes, essayIds }) };
}

/** Ngày hôm nay giờ VN, DD/MM/YYYY (như todayDmY phía client). */
export function todayDmYVn(now) {
  const date = new Date(Number(now) + 7 * 60 * 60 * 1000);
  const dd = String(date.getUTCDate()).padStart(2, "0");
  const mm = String(date.getUTCMonth() + 1).padStart(2, "0");
  return dd + "/" + mm + "/" + date.getUTCFullYear();
}

/**
 * Chạy bảo trì ảnh hoạt động + bài viết trên bản Khách.
 * Còn khoá draft/ → { error: "draft_exists" }, không làm gì.
 */
export async function runMaintenance(env, opts = {}) {
  const now = opts.now != null ? Number(opts.now) : Date.now();
  const status = await maintenanceStatus(env);
  if (status.sections.length) {
    return { error: "draft_exists", drafts: status.drafts, sections: status.sections };
  }
  const photoState0 = await photoState(env);
  const essayState0 = await essayState(env, todayDmYVn(now));
  const photoPlan = planPhotoMaintenance(photoState0);
  const essayPlan = planEssayMaintenance(essayState0);
  let liveChanges = 0;
  liveChanges += await applyPlan(env, photoPlan);
  if (!essayPlan.skipped) liveChanges += await applyPlan(env, essayPlan);
  /* Bài ẩn: bỏ id không còn trong index bản Khách. Index hỏng → không dọn. */
  const hidden0 = await readHidden(env);
  let hiddenPruned = [];
  if (!essayPlan.skipped) {
    const liveIndex = essayState0.indexR2 != null ? essayState0.indexR2 : essayState0.indexKv;
    const keep = liveIndex == null ? new Set() : keptEssayIds(liveIndex);
    if (keep) hiddenPruned = (await pruneHidden(env, keep, { now })).removed;
    liveChanges += hiddenPruned.length ? 1 : 0;
  }
  /* Bước cuối: bộ đếm theo danh sách Khách + Nháp (không quét file). */
  const counterPlan = planCounterMaintenance(await counterStateFromLists(env, photoState0, essayState0, photoPlan, essayPlan, hidden0));
  liveChanges += await applyPlan(env, counterPlan);
  const at = new Date(now).toISOString();
  await env.MINT_DATA.put(MAINTENANCE_LAST_KEY, at);
  const restoredCount = photoPlan.draft.length + (essayPlan.skipped ? 0 : essayPlan.draft.length);
  return {
    ok: true,
    at,
    restored: restoredCount > 0,
    draftWrites: restoredCount,
    liveChanges,
    draftCounts: draftCountsOf(photoPlan.findings, essayPlan.skipped ? null : essayPlan.findings),
    photos: photoPlan.findings,
    essays: { ...essayPlan.findings, skipped: Boolean(essayPlan.skipped), hiddenPruned },
    counters: counterPlan.findings.counters,
  };
}

/**
 * Bảo trì theo bước: POST /api/maintenance/run { phase: "photos" | "essays" | "counters" }.
 * Không có phase → chạy gộp như cũ (runMaintenance), giữ nguyên cho tương thích.
 * Mỗi bước tự kiểm tra bản nháp như bản gộp. Bước ảnh khi bắt đầu mà không còn nháp thì ghi dấu
 * maintenance/phases; bước bài và bước bộ đếm thấy dấu này thì vẫn chạy dù bước trước vừa phục hồi vào Nháp.
 * Không có dấu mà còn nháp → draft_exists. Bước bộ đếm xong thì xoá dấu.
 * Mỗi bước trả `phase` đúng tên bước đã chạy và `phases: true`; Worker cũ bỏ qua body và chạy gộp,
 * trả kết quả không có `phase`, nên giao diện nhận ra và coi là đã chạy đủ.
 * Mỗi bước đọc lại trạng thái mới nên chạy lại an toàn.
 * (Chỉnh bởi Grok Bot (Coder) — 16/12/2026, Bảo trì theo bước)
 */
/* Số mục Bảo trì đã đưa vào Nháp, theo mục: ảnh = số năm được thêm vào danh sách năm Nháp,
   bài = số bài được phục hồi vào Nháp. Giao diện dùng để báo người dùng cần kiểm tra và Xuất bản.
   (Chỉnh bởi Grok Bot (Coder) — 16/12/2026, kết quả Bảo trì) */
function draftCountsOf(photoFindings, essayFindings) {
  const photos = photoFindings && Array.isArray(photoFindings.restored) ? photoFindings.restored.length : 0;
  const essays = essayFindings && Array.isArray(essayFindings.restored) ? essayFindings.restored.length : 0;
  return { photos, essays };
}

export const MAINTENANCE_PHASES = ["photos", "essays", "counters"];
export const MAINTENANCE_PHASES_KEY = "maintenance/phases";

async function draftRefusal(env) {
  const status = await maintenanceStatus(env);
  if (status.sections.length) return { error: "draft_exists", drafts: status.drafts, sections: status.sections };
  return null;
}

export async function runMaintenancePhase(env, phase, opts = {}) {
  const now = opts.now != null ? Number(opts.now) : Date.now();
  if (!MAINTENANCE_PHASES.includes(phase)) return { error: "unknown_phase", phases: true };
  if (phase === "photos") {
    const refused = await draftRefusal(env);
    if (refused) return refused;
    await env.MINT_DATA.put(MAINTENANCE_PHASES_KEY, new Date(now).toISOString());
    const photoPlan = planPhotoMaintenance(await photoState(env));
    const liveChanges = await applyPlan(env, photoPlan);
    return {
      ok: true,
      phase,
      phases: true,
      restored: photoPlan.draft.length > 0,
      draftWrites: photoPlan.draft.length,
      liveChanges,
      draftCounts: { ...draftCountsOf(photoPlan.findings, null) },
      photos: photoPlan.findings,
    };
  }
  const marker = await kvText(env, MAINTENANCE_PHASES_KEY);
  if (!marker) {
    const refused = await draftRefusal(env);
    if (refused) return refused;
  }
  if (phase === "essays") {
    const essayState0 = await essayState(env, todayDmYVn(now));
    const essayPlan = planEssayMaintenance(essayState0);
    let liveChanges = 0;
    if (!essayPlan.skipped) liveChanges += await applyPlan(env, essayPlan);
    /* Bài ẩn: bỏ id không còn trong index bản Khách, đọc lại index sau khi áp dụng kế hoạch bài. */
    let hiddenPruned = [];
    if (!essayPlan.skipped) {
      /* Như bản gộp: theo index Khách đọc lúc lập kế hoạch bài, trước khi áp dụng. */
      const liveIndex = essayState0.indexR2 != null ? essayState0.indexR2 : essayState0.indexKv;
      const keep = liveIndex == null ? new Set() : keptEssayIds(liveIndex);
      if (keep) hiddenPruned = (await pruneHidden(env, keep, { now })).removed;
      liveChanges += hiddenPruned.length ? 1 : 0;
    }
    return {
      ok: true,
      phase,
      phases: true,
      restored: !essayPlan.skipped && essayPlan.draft.length > 0,
      draftWrites: essayPlan.skipped ? 0 : essayPlan.draft.length,
      liveChanges,
      draftCounts: draftCountsOf(null, essayPlan.skipped ? null : essayPlan.findings),
      essays: { ...essayPlan.findings, skipped: Boolean(essayPlan.skipped), hiddenPruned },
    };
  }
  const counterPlan = planCounterMaintenance(await freshCounterState(env));
  const liveChanges = await applyPlan(env, counterPlan);
  const at = new Date(now).toISOString();
  await env.MINT_DATA.put(MAINTENANCE_LAST_KEY, at);
  await env.MINT_DATA.delete(MAINTENANCE_PHASES_KEY);
  return { ok: true, phase, phases: true, at, restored: false, liveChanges, draftCounts: { photos: 0, essays: 0 }, counters: counterPlan.findings.counters };
}
