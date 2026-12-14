/**
 * Bộ đếm chung, không bao giờ dùng lại (kiểu bộ đếm máy ảnh).
 *  - essay-image: mọi ảnh/video của mọi bài → essays/{id}/anh-00042.webp
 *  - essay-text:  mọi khối chữ của mọi bài → essays/{id}/van-ban-00017.txt
 *  - photo:       mọi ảnh hoạt động mọi năm → activity/2026/00125.webp
 * Số đã cấp không cấp lại, bất kể đuôi file. Lưu ở R2 counters/{kind}.json — ngoài draft/ và
 * ngoài mọi mục xuất bản, nên bỏ nháp không lùi bộ đếm. Cấp số luôn ≥ (số lớn nhất đang có trên
 * R2, cả Khách lẫn nháp) + 1. Ghi bằng R2 put có điều kiện etag (thử lại khi xung đột).
 * (Chỉnh bởi Grok Bot (Coder) — 14/12/2026, bộ đếm chung)
 */

import { DRAFT_PREFIX } from "./draft-store.mjs";

const MEDIA_EXT = "(?:webp|jpe?g|png|gif|mp4|mov)";
export const COUNTER_KINDS = ["essay-image", "essay-text", "photo"];
const PATTERNS = {
  "essay-image": new RegExp("^essays/\\d+/anh-(\\d+)\\." + MEDIA_EXT + "$", "i"),
  "essay-text": /^essays\/\d+\/van-ban-(\d+)\.txt$/i,
  /* Ảnh hoạt động: tên cũ 0001.webp (4 số) và mới 00125.webp (5 số) đều tính. */
  photo: new RegExp("^activity/\\d{4}/(\\d+)[^/]*\\." + MEDIA_EXT + "$", "i"),
};
const MAX_RESERVE = 200;

export function counterKey(kind) {
  return "counters/" + kind + ".json";
}

export function counterKnown(kind) {
  return COUNTER_KINDS.includes(String(kind));
}

/** Số của file theo loại bộ đếm (khoá logic, bỏ draft/). Không khớp → 0. */
export function counterNumberOf(kind, key) {
  const logical = String(key || "").startsWith(DRAFT_PREFIX) ? String(key).slice(DRAFT_PREFIX.length) : String(key || "");
  const match = logical.match(PATTERNS[kind]);
  return match ? Number(match[1]) : 0;
}

/** { "essay-image": max, "essay-text": max, photo: max } trên danh sách khoá. */
export function counterMaxes(keys) {
  const out = {};
  for (const kind of COUNTER_KINDS) out[kind] = 0;
  for (const key of keys || []) {
    for (const kind of COUNTER_KINDS) {
      const n = counterNumberOf(kind, key);
      if (n > out[kind]) out[kind] = n;
    }
  }
  return out;
}

export function counterStem(kind, n) {
  const pad = String(n).padStart(5, "0");
  if (kind === "essay-image") return "anh-" + pad;
  if (kind === "essay-text") return "van-ban-" + pad;
  return pad;
}

/** Đọc bộ đếm: { next } (số kế tiếp được cấp). Không có / hỏng → null. */
export function parseCounter(text) {
  if (text == null) return null;
  try {
    const value = JSON.parse(String(text));
    const next = Number(value && value.next);
    return Number.isFinite(next) && next >= 1 ? { next: Math.floor(next) } : null;
  } catch (error) {
    return null;
  }
}

async function listRaw(store, prefix) {
  const keys = [];
  let cursor;
  do {
    const page = await store.list({ prefix, cursor, limit: 1000 });
    for (const obj of page.objects || []) {
      if (obj && obj.key) keys.push(obj.key);
    }
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  return keys;
}

/** Khoá R2 bài viết + ảnh hoạt động, Khách và (tuỳ chọn) nháp. */
export async function counterScanKeys(env, includeDraft = true) {
  const keys = [...(await listRaw(env.MINT_MEDIA, "essays/")), ...(await listRaw(env.MINT_MEDIA, "activity/"))];
  if (includeDraft) {
    keys.push(...(await listRaw(env.MINT_MEDIA, DRAFT_PREFIX + "essays/")));
    keys.push(...(await listRaw(env.MINT_MEDIA, DRAFT_PREFIX + "activity/")));
  }
  return keys;
}

/**
 * Giữ "count" số liên tiếp. Trả { kind, numbers, stems }.
 * Giới hạn: một admin; hai lần cấp cùng lúc được chặn bằng etag (R2 onlyIf), thử lại tối đa 8 lần.
 * Lần đầu (chưa có khoá) ghi không điều kiện — hai lần cấp đầu tiên cùng lúc có thể trùng số (hiếm).
 */
export async function reserveNumbers(env, kind, count, opts = {}) {
  if (!counterKnown(kind)) return { error: "unknown_counter" };
  const n = Math.max(1, Math.min(MAX_RESERVE, Math.floor(Number(count) || 1)));
  const maxes = counterMaxes(await counterScanKeys(env, true));
  const key = counterKey(kind);
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const obj = await env.MINT_MEDIA.get(key);
    const current = obj ? parseCounter(await obj.text()) : null;
    const start = Math.max(current ? current.next : 1, maxes[kind] + 1);
    const body = JSON.stringify({ next: start + n, updatedAt: new Date(opts.now != null ? opts.now : Date.now()).toISOString() });
    const putOpts = { httpMetadata: { contentType: "application/json; charset=utf-8" } };
    if (obj && obj.etag) putOpts.onlyIf = { etagMatches: obj.etag };
    const written = await env.MINT_MEDIA.put(key, body, putOpts);
    if (written === null) continue; /* etag đổi giữa chừng → đọc lại */
    const numbers = [];
    for (let i = 0; i < n; i += 1) numbers.push(start + i);
    return { kind, numbers, stems: numbers.map((num) => counterStem(kind, num)) };
  }
  return { error: "counter_busy" };
}
