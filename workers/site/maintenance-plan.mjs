import { essayIdFromStorageKey, normalizeEssayId } from "./essay-cleanup.mjs";

const PHOTO_MEDIA = /\.(webp|jpe?g|png|gif|mp4|mov)$/i;

function lines(text) {
  return String(text ?? "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function yearsInText(text) {
  return lines(text).filter((year) => /^\d{4}$/.test(year));
}

function draftFlag(map, key) {
  if (!map) return false;
  if (typeof map.has === "function") return map.has(key);
  return Boolean(map[key]);
}

function sameSet(a, b) {
  if (a.length !== b.length) return false;
  const set = new Set(a);
  return b.every((item) => set.has(item));
}

/**
 * Ảnh hoạt động.
 * `yearsText === null` và không có file → không làm gì.
 * Có file mà list năm hoặc list năm đó trống/thiếu → viết lại list, không xóa file.
 * List đọc được và có tên → file thừa thêm vào list, không xóa file.
 * List đó đã là nháp thì không thêm lại tên đã gỡ.
 * Năm không còn tên và không còn file → gỡ năm.
 * `source.draftYears` / `source.draftLists`: list năm hoặc list năm đó đã ghi ở nháp.
 */
export function planPhotoMaintenance(yearsText, listsByYear, r2Keys, source) {
  const mediaByYear = new Map();
  const yearsOnDisk = new Set();
  for (const key of r2Keys || []) {
    const match = String(key).match(/^activity\/(\d{4})\/(.+)$/);
    if (!match) continue;
    yearsOnDisk.add(match[1]);
    if (match[2] === "_list.txt" || match[2] === "_meta.json") continue;
    if (!PHOTO_MEDIA.test(match[2])) continue;
    if (!mediaByYear.has(match[1])) mediaByYear.set(match[1], []);
    mediaByYear.get(match[1]).push(match[2]);
  }
  if (yearsText == null && mediaByYear.size === 0) {
    return { skipped: true, deleteR2: [], deleteKv: [], listWrites: [], yearsText: null };
  }
  const named = yearsText == null ? [] : yearsInText(yearsText);
  const from = source || {};
  const years = new Set(from.draftYears ? named : [...named, ...yearsOnDisk]);
  const deleteR2 = [];
  const deleteKv = [];
  const listWrites = [];
  const stay = [];
  for (const year of years) {
    const media = [...(mediaByYear.get(year) || [])].sort();
    const raw = Object.prototype.hasOwnProperty.call(listsByYear || {}, year)
      ? listsByYear[year]
      : null;
    const names = raw == null ? [] : lines(raw).filter((name) => name !== "_list.txt" && name !== "_meta.json");
    const listBlank = raw == null || names.length === 0;
    const listFromDraft = draftFlag(from.draftLists, year);
    if (media.length && listBlank) {
      if (!listFromDraft) listWrites.push({ year, body: `${media.join("\n")}\n` });
      stay.push(year);
      continue;
    }
    if (!media.length && listBlank) {
      deleteR2.push(`activity/${year}/_list.txt`, `activity/${year}/_meta.json`);
      deleteKv.push(`activity/${year}/list`, `activity/${year}/meta`);
      continue;
    }
    if (!media.length) {
      stay.push(year);
      continue;
    }
    const known = new Set(names);
    const extras = media.filter((name) => !known.has(name)).sort();
    if (extras.length && !listFromDraft) {
      listWrites.push({ year, body: `${[...names, ...extras].join("\n")}\n` });
    }
    stay.push(year);
  }
  const wantYears = [...new Set(stay)].sort((a, b) => Number(b) - Number(a));
  return {
    skipped: false,
    deleteR2,
    deleteKv,
    listWrites,
    yearsText: sameSet(named, wantYears) ? null : wantYears.length ? `${wantYears.join("\n")}\n` : "",
  };
}

/**
 * Bài viết.
 * Index không đọc được → không xóa.
 * Index rỗng mà vẫn còn file hoặc meta → giữ nguyên.
 * Bài không có trong index mà còn file nội dung trên R2 → thêm id vào index, không xóa file.
 * Chỉ còn meta KV hoặc chỉ _meta.json → không thêm (bài đã xoá, meta sót).
 * Index nháp đã có thì không thêm lại id đã gỡ.
 * Có trong index, meta thiếu hoặc `parts` rỗng trong khi còn file → không xóa file.
 * `parts` có tên → file thừa thêm vào `parts`, không xóa. Meta nháp thì không thêm lại.
 * `source.draftIndex` / `source.draftMetas`: index hoặc meta bài đã ghi ở nháp.
 */
export function planEssayMaintenance(indexText, metasById, r2Keys, kvKeys, source) {
  const empty = { skipped: true, deleteR2: [], deleteKv: [], metaWrites: [], indexText: null };
  if (indexText == null) return empty;
  let parsed;
  try {
    parsed = JSON.parse(String(indexText));
  } catch (error) {
    return empty;
  }
  if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.ids)) return empty;
  const keep = new Set();
  for (const id of parsed.ids) {
    const norm = normalizeEssayId(id);
    if (norm) keep.add(norm);
  }
  const filesById = new Map();
  for (const key of r2Keys || []) {
    const id = essayIdFromStorageKey(key);
    if (!id) continue;
    const name = String(key).slice(`essays/${id}/`.length);
    if (!filesById.has(id)) filesById.set(id, []);
    filesById.get(id).push({ key: String(key), name });
  }
  const kvRows = [];
  for (const key of kvKeys || []) {
    const id = essayIdFromStorageKey(key);
    if (id) kvRows.push({ key: String(key), id });
  }
  if (keep.size === 0 && (filesById.size > 0 || kvRows.length > 0)) return empty;
  const from = source || {};
  const metaWrites = [];
  const restore = new Set();
  /* Chỉ khôi phục bài còn file nội dung trên R2 (khác _meta.json). Client ghi file
     trước, meta sau, index cuối — bài nháp mà ghi index lỗi vẫn có file nên vẫn khôi phục.
     Meta chỉ còn ở KV (sót lại sau xuất bản xoá bài) hoặc chỉ _meta.json (chép từ KV
     khi đọc) không phải bài thật → không thêm lại vào index.
     (Chỉnh bởi Grok Bot (Coder) — 14/12/2026, lỗi 1) */
  if (!from.draftIndex) {
    for (const [id, files] of filesById) {
      if (keep.has(id)) continue;
      if (files.some((file) => file.name !== "_meta.json")) restore.add(id);
    }
  }
  for (const [id, files] of filesById) {
    if (!keep.has(id)) continue;
    const metaText = metasById ? metasById[id] : null;
    if (metaText == null) continue;
    let meta;
    try {
      meta = JSON.parse(String(metaText));
    } catch (error) {
      continue;
    }
    if (!meta || !Array.isArray(meta.parts)) continue;
    const partNames = meta.parts.map((name) => String(name));
    const fileParts = files.filter((file) => file.name !== "_meta.json");
    if (partNames.length === 0 && fileParts.length > 0) continue;
    if (draftFlag(from.draftMetas, id)) continue;
    const known = new Set(partNames);
    const extras = fileParts.map((file) => file.name).filter((name) => !known.has(name)).sort();
    if (!extras.length) continue;
    metaWrites.push({
      id,
      body: JSON.stringify({ ...meta, parts: [...partNames, ...extras] }),
    });
  }
  let nextIndex = null;
  if (restore.size) {
    const ids = [...parsed.ids];
    const have = new Set(ids.map((id) => normalizeEssayId(id)));
    for (const id of [...restore].sort()) {
      if (!have.has(id)) ids.push(id);
    }
    nextIndex = JSON.stringify({ ...parsed, ids });
  }
  return { skipped: false, deleteR2: [], deleteKv: [], metaWrites, indexText: nextIndex };
}
