/**
 * Bộ đếm chung, không bao giờ dùng lại (kiểu bộ đếm máy ảnh).
 *  - essay:       số bài viết, 3 chữ số → essays/001/… (giữ lúc Lưu bài mới lần đầu vào Nháp)
 *  - photo:       mọi ảnh hoạt động mọi năm → activity/{năm}/photo_0000001.webp
 *  - essay-image: mọi ảnh/video của mọi bài → essays/{id}/pic_0000001.webp|.mp4
 *  - essay-text:  mọi khối chữ của mọi bài → essays/{id}/text_0000001.txt
 * Số đã cấp không cấp lại. Lưu ở R2 counters/{kind}.json — ngoài draft/ và ngoài mọi mục xuất bản,
 * nên bỏ nháp không lùi bộ đếm.
 * CẤP SỐ chỉ đọc bộ đếm đã lưu rồi tăng. Thiếu khoá → { error: "counter_missing" } (không tự tạo, chạy Bảo trì).
 * KIỂM TRA nằm ở Bảo trì, bước cuối: đọc danh sách (list ảnh, meta bài, index, bài ẩn) của Khách + Nháp,
 * không quét file (counterNeeds).
 * Ghi bằng R2 put có điều kiện etag (thử lại khi xung đột).
 * (Chỉnh bởi Grok Bot (Coder) — 15/12/2026, thêm bộ đếm số bài, thiếu bộ đếm thì từ chối, kiểm tra theo danh sách)
 */

export const COUNTER_KINDS = ["essay", "essay-image", "essay-text", "photo"];
const MEDIA_EXT = "(?:webp|jpe?g|png|gif|mp4|mov)";
const PHOTO_NAME = new RegExp("^photo_(\\d+)\\." + MEDIA_EXT + "$", "i");
const PIC_NAME = new RegExp("^pic_(\\d+)\\." + MEDIA_EXT + "$", "i");
const TEXT_NAME = /^text_(\d+)\.txt$/i;
const PREFIX = { "essay-image": "pic_", "essay-text": "text_", photo: "photo_" };
const MAX_RESERVE = 200;

export function counterKey(kind) {
  return "counters/" + kind + ".json";
}

export function counterKnown(kind) {
  return COUNTER_KINDS.includes(String(kind));
}

/** Tên/số theo bộ đếm: essay → "007"; còn lại → pic_/text_/photo_ + 7 chữ số. */
export function counterStem(kind, n) {
  if (kind === "essay") return String(n).padStart(3, "0");
  return PREFIX[kind] + String(n).padStart(7, "0");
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

function lineNames(text) {
  return String(text ?? "")
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function parseJson(text) {
  if (text == null) return null;
  try {
    const value = JSON.parse(String(text));
    return value && typeof value === "object" ? value : null;
  } catch (error) {
    return null;
  }
}

function idNumber(raw) {
  const text = String(raw ?? "").trim();
  return /^\d+$/.test(text) ? Number(text) : 0;
}

/**
 * Số lớn nhất đã dùng cho từng bộ đếm, chỉ từ danh sách (không quét file).
 * src: {
 *   photoLists:  [text của activity/{năm}/_list.txt hoặc KV list — Khách + Nháp],
 *   essayMetas:  [text của essays/{id}/_meta.json hoặc KV meta — Khách + Nháp],
 *   essayIndexes:[text của essays/_index.json hoặc KV index — Khách + Nháp] (ids + nextId-1),
 *   essayIds:    [id thêm: bài ẩn, id thư mục có meta…]
 * }
 * Trả { essay, "essay-image", "essay-text", photo } (0 = chưa dùng số nào).
 */
export function counterNeeds(src = {}) {
  const out = { essay: 0, "essay-image": 0, "essay-text": 0, photo: 0 };
  const bump = (kind, n) => {
    if (Number.isFinite(n) && n > out[kind]) out[kind] = n;
  };
  for (const text of src.photoLists || []) {
    for (const name of lineNames(text)) {
      const match = name.match(PHOTO_NAME);
      if (match) bump("photo", Number(match[1]));
    }
  }
  for (const text of src.essayMetas || []) {
    const meta = parseJson(text);
    if (!meta || !Array.isArray(meta.parts)) continue;
    for (const raw of meta.parts) {
      const name = String(raw || "");
      const pic = name.match(PIC_NAME);
      if (pic) bump("essay-image", Number(pic[1]));
      const txt = name.match(TEXT_NAME);
      if (txt) bump("essay-text", Number(txt[1]));
    }
  }
  for (const text of src.essayIndexes || []) {
    const index = parseJson(text);
    if (!index) continue;
    if (Array.isArray(index.ids)) for (const id of index.ids) bump("essay", idNumber(id));
    const next = Number(index.nextId);
    if (Number.isFinite(next) && next >= 2) bump("essay", Math.floor(next) - 1);
  }
  for (const id of src.essayIds || []) bump("essay", idNumber(id));
  return out;
}

/**
 * Giữ "count" số liên tiếp (1..200). Trả { kind, numbers, stems }.
 * Chỉ đọc bộ đếm đã lưu → ghi next + count, có điều kiện etag.
 * Chưa có khoá → { error: "counter_missing" }: không tự tạo, không đoán số (Bảo trì tạo lại theo danh sách).
 * Khoá có nhưng hỏng → { error: "counter_corrupt" }.
 * Hai lần cấp cùng lúc được chặn bằng etag (R2 onlyIf), thử lại tối đa 8 lần → { error: "counter_busy" }.
 */
export async function reserveNumbers(env, kind, count, opts = {}) {
  if (!counterKnown(kind)) return { error: "unknown_counter" };
  const n = Math.max(1, Math.min(MAX_RESERVE, Math.floor(Number(count) || 1)));
  const key = counterKey(kind);
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const obj = await env.MINT_MEDIA.get(key);
    if (!obj) return { error: "counter_missing", kind };
    const current = parseCounter(await obj.text());
    if (!current) return { error: "counter_corrupt", kind };
    const start = current.next;
    const body = JSON.stringify({ next: start + n, updatedAt: new Date(opts.now != null ? opts.now : Date.now()).toISOString() });
    const putOpts = { httpMetadata: { contentType: "application/json; charset=utf-8" } };
    if (obj.etag) putOpts.onlyIf = { etagMatches: obj.etag };
    const written = await env.MINT_MEDIA.put(key, body, putOpts);
    if (written === null) continue; /* etag đổi giữa chừng → đọc lại */
    const numbers = [];
    for (let i = 0; i < n; i += 1) numbers.push(start + i);
    return { kind, numbers, stems: numbers.map((num) => counterStem(kind, num)) };
  }
  return { error: "counter_busy" };
}
