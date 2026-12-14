import { essayIdFromStorageKey, normalizeEssayId } from "./essay-cleanup.mjs";
import { COUNTER_KINDS, counterKey, counterMaxes, parseCounter } from "./counters.mjs";

/*
 * Bảo trì (thiết kế mới — chạy tay từ menu Bảo trì, chỉ khi KHÔNG còn bản nháp).
 * Hàm thuần: nhận ảnh chụp bản Khách (R2 + KV), trả về việc cần làm.
 *  - live: sửa thẳng bản Khách, chỉ gồm xoá meta sót và đồng bộ bản sao R2/KV
 *    (không đổi nội dung khách thấy, không đổi dấu vân tay xuất bản).
 *  - draft: phục hồi vào Nháp (bài/ảnh lạc mẹ, meta thiếu). Có draft ⇒ nút Xuất bản sáng.
 * (Chỉnh bởi Grok Bot (Coder) — 14/12/2026, thiết kế bảo trì mới)
 */

const PHOTO_MEDIA = /\.(webp|jpe?g|png|gif|mp4|mov)$/i;
const ESSAY_PART = /^[\w.-]+\.(txt|webp|jpe?g|png|gif|mp4|mov)$/i;
const JSON_TYPE = "application/json; charset=utf-8";
const TEXT_TYPE = "text/plain; charset=utf-8";
export const UNTITLED = "Chưa có tiêu đề";

function own(obj, key) {
  return Boolean(obj) && Object.prototype.hasOwnProperty.call(obj, key);
}

function pick(obj, key) {
  if (!own(obj, key)) return null;
  const value = obj[key];
  return value == null ? null : String(value);
}

function lines(text) {
  return String(text ?? "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function parseObject(text) {
  if (text == null) return null;
  try {
    const value = JSON.parse(String(text));
    return value && typeof value === "object" && !Array.isArray(value) ? value : null;
  } catch (error) {
    return null;
  }
}

function parseEssayMeta(text) {
  const meta = parseObject(text);
  return meta && Array.isArray(meta.parts) ? meta : null;
}

function parseIndex(text) {
  const index = parseObject(text);
  return index && Array.isArray(index.ids) ? index : null;
}

function leadingNumber(name) {
  const match = String(name).match(/^(\d+)/);
  return match ? Number(match[1]) : 0;
}

function emptyPlan(extra) {
  return {
    skipped: false,
    findings: {},
    live: { deleteR2: [], deleteKv: [], putR2: [], putKv: [] },
    draft: [],
    ...extra,
  };
}

/**
 * Bản sao R2 + KV của một file text (list/meta/index).
 * R2 hợp lệ mà KV khác → ghi KV = R2. R2 thiếu, KV hợp lệ → chép KV sang R2
 * (giống đường đọc photoTextGet đã làm). Hai trường hợp không đổi nội dung khách thấy.
 */
function mirror(plan, r2Key, kvKey, r2Text, kvText, valid, label) {
  if (r2Text != null) {
    if (!valid(r2Text)) return;
    if (kvText !== r2Text) {
      plan.live.putKv.push({ key: kvKey, body: r2Text });
      plan.findings.synced.push({ what: label, from: "r2" });
    }
    return;
  }
  if (kvText != null && valid(kvText)) {
    plan.live.putR2.push({ key: r2Key, body: kvText, contentType: r2Key.endsWith(".json") ? JSON_TYPE : TEXT_TYPE });
    plan.findings.synced.push({ what: label, from: "kv" });
  }
}

/**
 * Bài viết. Đối chiếu với index bản Khách.
 * state: { indexR2, indexKv, r2Keys, kvKeys, metaR2: {id: text}, metaKv: {id: text}, today }
 *  - Meta sót: id không có trong index, không còn file nội dung → xoá meta (R2 + KV) trên Khách.
 *  - Thiếu file: có trong index + meta, thiếu file (kể cả bài không có file nào) → chỉ báo not found.
 *    Bài trong index có meta parts rỗng và không có file = bài rỗng hợp lệ, giữ, không báo.
 *  - Lạc mẹ: có file nội dung mà id không có trong index → phục hồi vào Nháp
 *    (index + meta; dùng title/parts thật nếu meta còn, không thì "Chưa có tiêu đề", ngày hôm nay, khối theo tên file).
 *  - File lạc trong bài có trong index (không có trong parts) → thêm vào parts ở Nháp.
 *  - Thiếu meta: có trong index, có file, meta thiếu/hỏng → tạo lại meta ở Nháp.
 *  - Meta/index phục hồi chỉ trỏ tới file thật sự có; nextId > mọi id.
 */
export function planEssayMaintenance(state = {}) {
  const plan = emptyPlan();
  plan.findings = { leftoverMeta: [], restored: [], notFound: [], synced: [], invalidFiles: [], indexFixed: null };
  const indexR2 = state.indexR2 == null ? null : String(state.indexR2);
  const indexKv = state.indexKv == null ? null : String(state.indexKv);
  const indexText = indexR2 != null ? indexR2 : indexKv;
  let index = null;
  if (indexText != null) {
    index = parseIndex(indexText);
    if (!index) {
      plan.skipped = true;
      plan.findings.indexBroken = true;
      return plan;
    }
  }
  const ids = [];
  const inIndex = new Set();
  for (const raw of index ? index.ids : []) {
    const id = normalizeEssayId(raw);
    if (id && !inIndex.has(id)) {
      inIndex.add(id);
      ids.push(raw);
    }
  }
  const filesById = new Map();
  const r2MetaIds = new Set();
  for (const key of state.r2Keys || []) {
    const id = essayIdFromStorageKey(key);
    if (!id) continue;
    const name = String(key).slice(String(key).indexOf("/", "essays/".length) + 1);
    if (!filesById.has(id)) filesById.set(id, { keys: [], content: [], invalid: [] });
    const row = filesById.get(id);
    row.keys.push(String(key));
    if (name === "_meta.json") {
      r2MetaIds.add(id);
      continue;
    }
    if (ESSAY_PART.test(name)) row.content.push(name);
    else row.invalid.push(name);
  }
  const kvById = new Map();
  for (const key of state.kvKeys || []) {
    const id = essayIdFromStorageKey(key);
    if (!id) continue;
    if (!kvById.has(id)) kvById.set(id, []);
    kvById.get(id).push(String(key));
  }
  const allIds = [...new Set([...inIndex, ...filesById.keys(), ...kvById.keys()])].sort();
  const today = String(state.today || "");
  const restoreIds = [];
  let maxId = 0;

  for (const id of allIds) {
    const files = filesById.get(id) || { keys: [], content: [], invalid: [] };
    const content = [...new Set(files.content)].sort();
    if (files.invalid.length) plan.findings.invalidFiles.push({ id, names: [...files.invalid].sort() });
    const metaR2 = pick(state.metaR2, id);
    const metaKv = pick(state.metaKv, id);
    const r2Meta = parseEssayMeta(metaR2);
    const kvMeta = parseEssayMeta(metaKv);
    /* Đọc như site: R2 trước, R2 thiếu mới lấy KV. */
    const effective = metaR2 != null ? r2Meta : kvMeta;
    const recovered = r2Meta || kvMeta;
    const titleOf = (meta) => (meta && String(meta.title || "").trim()) || "";
    const metaKeyR2 = "essays/" + id + "/_meta.json";
    const metaKeyKv = "essays/" + id + "/meta";

    if (!inIndex.has(id)) {
      if (content.length === 0 && files.invalid.length === 0) {
        plan.live.deleteR2.push(...files.keys);
        plan.live.deleteKv.push(...(kvById.get(id) || []));
        plan.findings.leftoverMeta.push({ id, title: titleOf(recovered) });
        continue;
      }
      if (content.length === 0) continue; /* chỉ có file lạ: báo invalidFiles, không đoán */
      const meta = buildEssayMeta(recovered, content, today);
      plan.draft.push({ r2Key: metaKeyR2, kvKey: metaKeyKv, body: JSON.stringify(meta), contentType: JSON_TYPE });
      restoreIds.push(id);
      maxId = Math.max(maxId, Number(id));
      plan.findings.restored.push({
        id,
        title: meta.title,
        kind: "orphan",
        blocks: meta.parts.length,
        dropped: recovered ? recovered.parts.map(String).filter((name) => !content.includes(name)) : [],
        hadMeta: Boolean(recovered),
      });
      continue;
    }

    maxId = Math.max(maxId, Number(id));
    if (!effective) {
      if (content.length === 0) {
        plan.findings.notFound.push({ id, title: titleOf(recovered), missing: [], noMeta: true });
        continue;
      }
      const meta = buildEssayMeta(recovered, content, today);
      plan.draft.push({ r2Key: metaKeyR2, kvKey: metaKeyKv, body: JSON.stringify(meta), contentType: JSON_TYPE });
      plan.findings.restored.push({
        id,
        title: meta.title,
        kind: "missingMeta",
        blocks: meta.parts.length,
        dropped: recovered ? recovered.parts.map(String).filter((name) => !content.includes(name)) : [],
        hadMeta: Boolean(recovered),
      });
      continue;
    }
    const parts = effective.parts.map((name) => String(name));
    const have = new Set(content);
    const missing = parts.filter((name) => !have.has(name));
    const known = new Set(parts);
    const extras = content.filter((name) => !known.has(name));
    if (extras.length) {
      const meta = buildEssayMeta(effective, content, today);
      plan.draft.push({ r2Key: metaKeyR2, kvKey: metaKeyKv, body: JSON.stringify(meta), contentType: JSON_TYPE });
      plan.findings.restored.push({
        id,
        title: meta.title,
        kind: "extraFiles",
        blocks: meta.parts.length,
        added: extras.length,
        dropped: missing,
        hadMeta: true,
      });
      continue;
    }
    if (missing.length) plan.findings.notFound.push({ id, title: titleOf(effective), missing });
    mirror(plan, metaKeyR2, metaKeyKv, metaR2, metaKv, (t) => Boolean(parseEssayMeta(t)), "essays/" + id + "/meta");
  }

  const nextId = index ? Number(index.nextId) : NaN;
  const needNext = !(Number.isFinite(nextId) && nextId > maxId);
  if (restoreIds.length || (index && needNext && maxId > 0)) {
    const nextIds = [...ids, ...restoreIds];
    const body = JSON.stringify({
      ...(index || {}),
      nextId: Math.max(Number.isFinite(nextId) ? Math.floor(nextId) : 1, maxId + 1),
      ids: nextIds,
    });
    if (restoreIds.length) {
      plan.draft.push({ r2Key: "essays/_index.json", kvKey: "essays/index", body, contentType: JSON_TYPE });
    } else {
      /* Chỉ sửa bộ đếm id bài (nextId): ghi thẳng Khách, không bật Xuất bản. (Chỉnh bởi Grok Bot (Coder) — 14/12/2026) */
      plan.live.putR2.push({ key: "essays/_index.json", body, contentType: JSON_TYPE });
      plan.live.putKv.push({ key: "essays/index", body });
      plan.findings.indexFixed = { nextId: Math.max(1, maxId + 1) };
    }
  } else if (index) {
    mirror(plan, "essays/_index.json", "essays/index", indexR2, indexKv, (t) => Boolean(parseIndex(t)), "essays/index");
  }
  return plan;
}

/** Meta bài đủ trường: title, date, parts (chỉ file có thật, không trùng). Giữ trường khác của meta cũ. */
function buildEssayMeta(base, content, today) {
  const files = new Set(content);
  const parts = [];
  for (const name of base && Array.isArray(base.parts) ? base.parts : []) {
    const text = String(name);
    if (files.has(text) && !parts.includes(text)) parts.push(text);
  }
  for (const name of [...content].sort()) {
    if (!parts.includes(name)) parts.push(name);
  }
  const title = (base && String(base.title || "").trim()) || UNTITLED;
  const date = (base && String(base.date || "").trim()) || today;
  return { ...(base || {}), title, date, parts };
}

/**
 * Ảnh hoạt động. Đối chiếu với _years.txt và _list.txt từng năm của bản Khách.
 * state: { yearsR2, yearsKv, r2Keys, lists: {year: {r2, kv}}, metas: {year: {r2, kv}} }
 *  - File trong activity/{năm}/ không có trong list → thêm vào list ở Nháp; năm chưa có trong _years → thêm năm ở Nháp.
 *  - Tên trong list mà file không có → chỉ báo not found (list phục hồi thì bỏ tên đó).
 *  - _meta.json (nextId) không bao giờ xoá; thiếu/hỏng/nhỏ hơn số ảnh lớn nhất → ghi lại ở Nháp, nextId > mọi số ảnh.
 */
export function planPhotoMaintenance(state = {}) {
  const plan = emptyPlan();
  plan.findings = { restored: [], notFound: [], synced: [], metaFixed: [] };
  const mediaByYear = new Map();
  for (const key of state.r2Keys || []) {
    const match = String(key).match(/^activity\/(\d{4})\/([^/]+)$/);
    if (!match) continue;
    if (match[2] === "_list.txt" || match[2] === "_meta.json") continue;
    if (!PHOTO_MEDIA.test(match[2])) continue;
    if (!mediaByYear.has(match[1])) mediaByYear.set(match[1], []);
    mediaByYear.get(match[1]).push(match[2]);
  }
  const yearsR2 = state.yearsR2 == null ? null : String(state.yearsR2);
  const yearsKv = state.yearsKv == null ? null : String(state.yearsKv);
  const yearsText = yearsR2 != null ? yearsR2 : yearsKv;
  const named = lines(yearsText).filter((year) => /^\d{4}$/.test(year));
  const namedSet = new Set(named);
  const years = [...new Set([...named, ...mediaByYear.keys()])].sort((a, b) => Number(b) - Number(a));
  const addYears = [];
  for (const year of years) {
    const listR2 = pick(state.lists && state.lists[year], "r2");
    const listKv = pick(state.lists && state.lists[year], "kv");
    const metaR2 = pick(state.metas && state.metas[year], "r2");
    const metaKv = pick(state.metas && state.metas[year], "kv");
    const listText = listR2 != null ? listR2 : listKv;
    const names = lines(listText).filter((name) => name !== "_list.txt" && name !== "_meta.json");
    const media = [...new Set(mediaByYear.get(year) || [])].sort();
    const have = new Set(media);
    const known = new Set(names);
    const missing = names.filter((name) => !have.has(name));
    const extras = media.filter((name) => !known.has(name));
    const listed = namedSet.has(year);
    const metaText = metaR2 != null ? metaR2 : metaKv;
    const meta = parseObject(metaText);
    const nextId = meta ? Number(meta.nextId) : NaN;
    const maxNum = Math.max(0, ...media.map(leadingNumber), ...names.map(leadingNumber));
    const metaOk = Boolean(meta) && Number.isFinite(nextId) && nextId >= 1 && nextId > maxNum;
    const writeList = extras.length > 0;
    const addYear = !listed && media.length > 0;
    const writeMeta = !metaOk && media.length > 0;
    if (writeMeta) {
      /* nextId năm (tương thích cũ) là bộ đếm: ghi thẳng Khách (R2 + KV), không bật Xuất bản. */
      const fixed = Math.max(Number.isFinite(nextId) && nextId >= 1 ? Math.floor(nextId) : 1, maxNum + 1);
      const metaBody = JSON.stringify({ ...(meta || {}), nextId: fixed });
      plan.live.putR2.push({ key: "activity/" + year + "/_meta.json", body: metaBody, contentType: JSON_TYPE });
      plan.live.putKv.push({ key: "activity/" + year + "/meta", body: metaBody });
      plan.findings.metaFixed.push({ year, nextId: fixed });
    }
    if (writeList || addYear) {
      if (writeList) {
        const body = [...names.filter((name) => have.has(name)), ...extras].join("\n") + "\n";
        plan.draft.push({
          r2Key: "activity/" + year + "/_list.txt",
          kvKey: "activity/" + year + "/list",
          body,
          contentType: TEXT_TYPE,
        });
      }
      if (addYear) addYears.push(year);
      plan.findings.restored.push({
        year,
        added: extras.length,
        yearAdded: addYear,
        dropped: writeList ? missing : [],
      });
      if (missing.length) plan.findings.notFound.push({ year, missing });
      if (!writeList) mirrorList(plan, year, listR2, listKv, listed);
      if (!writeMeta) mirrorMeta(plan, year, metaR2, metaKv, listed);
      continue;
    }
    if (missing.length) plan.findings.notFound.push({ year, missing });
    if (listed && listText == null && media.length === 0) plan.findings.notFound.push({ year, missing: [], noList: true });
    mirrorList(plan, year, listR2, listKv, listed);
    if (!writeMeta) mirrorMeta(plan, year, metaR2, metaKv, listed);
  }
  if (addYears.length) {
    const want = [...new Set([...named, ...addYears])].sort((a, b) => Number(b) - Number(a));
    plan.draft.push({ r2Key: "activity/_years.txt", kvKey: "activity/years", body: want.join("\n") + "\n", contentType: TEXT_TYPE });
  } else if (yearsText != null) {
    mirror(plan, "activity/_years.txt", "activity/years", yearsR2, yearsKv, () => true, "activity/years");
  }
  return plan;
}

function mirrorList(plan, year, r2Text, kvText, listed) {
  if (!listed) return;
  mirror(plan, "activity/" + year + "/_list.txt", "activity/" + year + "/list", r2Text, kvText, () => true, "activity/" + year + "/list");
}

function mirrorMeta(plan, year, r2Text, kvText, listed) {
  if (!listed) return;
  mirror(plan, "activity/" + year + "/_meta.json", "activity/" + year + "/meta", r2Text, kvText, (t) => Boolean(parseObject(t)), "activity/" + year + "/meta");
}

/**
 * Bộ đếm chung (counters/{kind}.json). Phải lớn hơn mọi số file đang có trên bản Khách.
 * Hỏng hoặc ≤ số lớn nhất (khi có file đánh số) → ghi lại thẳng Khách, không bật Xuất bản.
 * Chưa có khoá thì bỏ qua: lần cấp đầu tự khởi tạo trên số lớn nhất.
 * state: { counters: { kind: text|null }, r2Keys }
 * (Chỉnh bởi Grok Bot (Coder) — 14/12/2026, bộ đếm chung)
 */
export function planCounterMaintenance(state = {}) {
  const plan = emptyPlan();
  plan.findings = { counters: [] };
  const maxes = counterMaxes(state.r2Keys || []);
  for (const kind of COUNTER_KINDS) {
    const current = parseCounter(pick(state.counters, kind));
    const max = maxes[kind] || 0;
    if (max === 0) continue;
    /* Chưa có khoá: lần cấp số đầu tự lấy (max + 1), không phải lỗi. */
    if (pick(state.counters, kind) == null) continue;
    if (current && current.next > max) continue;
    const next = max + 1;
    plan.live.putR2.push({ key: counterKey(kind), body: JSON.stringify({ next }), contentType: JSON_TYPE });
    plan.findings.counters.push({ kind, from: current ? current.next : null, to: next });
  }
  return plan;
}
