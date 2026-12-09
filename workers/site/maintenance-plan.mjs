import { essayIdFromStorageKey, normalizeEssayId } from "./essay-cleanup.mjs";

const PHOTO_MEDIA = /\.(webp|jpe?g|png|gif|mp4)$/i;

function lines(text) {
  return String(text ?? "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function yearsInText(text) {
  return lines(text).filter((year) => /^\d{4}$/.test(year));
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
 * List đọc được và có tên → xóa file không có trong list; tên thiếu file thì giữ.
 * Năm không còn tên và không còn file → gỡ năm.
 */
export function planPhotoMaintenance(yearsText, listsByYear, r2Keys) {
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
  const years = new Set([...named, ...yearsOnDisk]);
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
    if (media.length && listBlank) {
      listWrites.push({ year, body: `${media.join("\n")}\n` });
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
    for (const name of media) {
      if (!known.has(name)) deleteR2.push(`activity/${year}/${name}`);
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
 * Bài không có trong index → xóa file và meta.
 * Có trong index, meta thiếu hoặc `parts` rỗng trong khi còn file → không xóa file.
 * `parts` có tên → xóa file không có trong `parts`; tên thiếu file thì giữ.
 */
export function planEssayMaintenance(indexText, metasById, r2Keys, kvKeys) {
  const empty = { skipped: true, deleteR2: [], deleteKv: [] };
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
  const deleteR2 = [];
  const deleteKv = [];
  for (const [id, files] of filesById) {
    if (!keep.has(id)) {
      for (const file of files) deleteR2.push(file.key);
      continue;
    }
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
    const known = new Set(partNames);
    for (const file of fileParts) {
      if (!known.has(file.name)) deleteR2.push(file.key);
    }
  }
  for (const row of kvRows) {
    if (!keep.has(row.id)) deleteKv.push(row.key);
  }
  return { skipped: false, deleteR2, deleteKv };
}
