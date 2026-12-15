/**
 * Ẩn / hiện bài viết.
 * Danh sách bài ẩn chỉ nằm ở R2 bản Khách: essays/_hidden.json = { ids: ["003", …], updatedAt }.
 *  - Không có bản nháp, Xuất bản không bao giờ chép hay ghi đè file này; không nằm trong meta hay index.
 *  - Đổi ẩn/hiện có hiệu lực ngay, không cần Xuất bản, kể cả khi đang có nháp.
 *  - Khách: bài ẩn không có trong index, mở meta bài ẩn → 404 (như không có bài).
 *  - Admin đọc bằng phiên đăng nhập thấy đủ, bài ẩn mờ đi.
 *  - Xuất bản xoá bài, Bảo trì: bỏ id không còn trong index bản Khách.
 * Ghi: đọc mới rồi put có điều kiện etag, thử lại tối đa 8 lần.
 * (Chỉnh bởi Grok Bot (Coder) — 15/12/2026, ẩn/hiện bài viết)
 */

import { keptEssayIds, normalizeEssayId } from "./essay-cleanup.mjs";

export const HIDDEN_KEY = "essays/_hidden.json";
const JSON_TYPE = "application/json; charset=utf-8";

/** Text → mảng id đã chuẩn hoá. Không có → []. Hỏng → null. */
export function parseHidden(text) {
  if (text == null) return [];
  let value;
  try {
    value = JSON.parse(String(text));
  } catch (error) {
    return null;
  }
  if (!value || typeof value !== "object" || !Array.isArray(value.ids)) return null;
  const out = [];
  for (const raw of value.ids) {
    const id = normalizeEssayId(raw);
    if (id && !out.includes(id)) out.push(id);
  }
  return out;
}

/** Đọc thẳng R2 bản Khách (env gốc, không bọc nháp). { ids, obj, corrupt } */
export async function readHidden(env) {
  const obj = env && env.MINT_MEDIA ? await env.MINT_MEDIA.get(HIDDEN_KEY) : null;
  if (!obj) return { ids: [], obj: null, corrupt: false };
  const ids = parseHidden(await obj.text());
  return ids ? { ids, obj, corrupt: false } : { ids: [], obj, corrupt: true };
}

/** Bỏ id bị ẩn khỏi index (text JSON). Index hỏng → trả nguyên. */
export function filterIndexText(indexText, hiddenIds) {
  if (!hiddenIds || !hiddenIds.length) return indexText;
  let index;
  try {
    index = JSON.parse(String(indexText));
  } catch (error) {
    return indexText;
  }
  if (!index || typeof index !== "object" || !Array.isArray(index.ids)) return indexText;
  const hide = new Set(hiddenIds);
  index.ids = index.ids.filter((raw) => !hide.has(normalizeEssayId(raw)));
  return JSON.stringify(index);
}

/**
 * Sửa danh sách bằng mutate(ids) → ids mới (hoặc null = không đổi).
 * Có file: put onlyIf etag. Chưa có file: put không điều kiện (R2 không có "chỉ tạo nếu chưa có").
 */
async function updateHidden(env, mutate, now) {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const current = await readHidden(env);
    if (current.corrupt) return { error: "hidden_corrupt" };
    const next = mutate(current.ids.slice());
    if (!next) return { ok: true, ids: current.ids, changed: false };
    const body = JSON.stringify({ ids: next, updatedAt: new Date(now != null ? now : Date.now()).toISOString() });
    const opts = { httpMetadata: { contentType: JSON_TYPE } };
    if (current.obj && current.obj.etag) opts.onlyIf = { etagMatches: current.obj.etag };
    const written = await env.MINT_MEDIA.put(HIDDEN_KEY, body, opts);
    if (written === null) continue;
    return { ok: true, ids: next, changed: true };
  }
  return { error: "hidden_busy" };
}

/** Id đang có trong index bản Khách (R2, thiếu thì KV). null = không đọc được. */
export async function liveEssayIds(env) {
  const obj = await env.MINT_MEDIA.get("essays/_index.json");
  let text = obj ? await obj.text() : null;
  if (text == null && env.MINT_DATA) {
    const kv = await env.MINT_DATA.get("essays/index");
    text = kv == null ? null : String(kv);
  }
  if (text == null) return new Set();
  return keptEssayIds(text);
}

/** Ẩn (hidden=true) hoặc hiện một bài đã có trên bản Khách. */
export async function setEssayHidden(env, rawId, hidden, opts = {}) {
  const id = normalizeEssayId(rawId);
  if (!id) return { error: "bad_id" };
  const live = await liveEssayIds(env);
  if (!live) return { error: "index_broken" };
  if (!live.has(id)) return { error: "not_published", id };
  const result = await updateHidden(
    env,
    (ids) => {
      const has = ids.includes(id);
      if (hidden && !has) return [...ids, id].sort();
      if (!hidden && has) return ids.filter((x) => x !== id);
      return null;
    },
    opts.now
  );
  if (result.error) return { ...result, id };
  return { ok: true, id, hidden: Boolean(hidden), ids: result.ids, changed: result.changed };
}

/** Bỏ id không còn trong keep (Set id bản Khách). Trả { removed: [...] } hoặc { error }. */
export async function pruneHidden(env, keep, opts = {}) {
  if (!keep) return { removed: [] };
  let removed = [];
  const result = await updateHidden(
    env,
    (ids) => {
      removed = ids.filter((id) => !keep.has(id));
      return removed.length ? ids.filter((id) => keep.has(id)) : null;
    },
    opts.now
  );
  if (result.error) return { removed: [], error: result.error };
  return { removed: result.changed ? removed : [] };
}
