/** Id bài `008`. Chuỗi không phải số → rỗng. */
export function normalizeEssayId(id) {
  const text = String(id ?? "").trim();
  if (!/^\d+$/.test(text)) return "";
  return text.padStart(3, "0");
}

/** Id còn trong index. JSON hỏng hoặc không có `ids` → null (không dọn). */
export function keptEssayIds(indexText) {
  let parsed;
  try {
    parsed = JSON.parse(String(indexText || ""));
  } catch (error) {
    return null;
  }
  if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.ids)) return null;
  const keep = new Set();
  for (const id of parsed.ids) {
    const norm = normalizeEssayId(id);
    if (norm) keep.add(norm);
  }
  return keep;
}

/** `essays/008/...` → `008`. Index và cờ dọn không phải file của một bài. */
export function essayIdFromStorageKey(key) {
  const match = String(key || "").match(/^essays\/(\d+)\/.+/);
  return normalizeEssayId(match ? match[1] : "");
}

/**
 * Key R2/KV của bài không còn trong index.
 * `null` khi index không đọc được — caller không được xóa.
 */
export function orphanEssayStorageKeys(indexText, keys) {
  const keep = keptEssayIds(indexText);
  if (!keep) return null;
  const drop = [];
  for (const key of keys || []) {
    const id = essayIdFromStorageKey(key);
    if (id && !keep.has(id)) drop.push(key);
  }
  return drop;
}

/** Xóa bài: mọi object trong `essays/{id}/` cộng meta KV. Không chỉ `parts`. */
export function essayDeleteKeys(id, r2Keys) {
  const norm = normalizeEssayId(id);
  if (!norm) return { r2: [], kv: [] };
  const prefix = `essays/${norm}/`;
  const r2 = [];
  for (const key of r2Keys || []) {
    if (String(key).startsWith(prefix)) r2.push(key);
  }
  return { r2, kv: [`essays/${norm}/meta`] };
}
