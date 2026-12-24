/** Xuất bản: chép nháp đè bản khách theo từng mục, rồi xóa nháp của mục đó. */

import { DRAFT_PREFIX } from "./draft-store.mjs";
import { keptEssayIds, orphanEssayStorageKeys } from "./essay-cleanup.mjs";
import { HIDDEN_KEY, pruneHidden } from "./essay-hidden.mjs";

export const PUBLISH_SECTIONS = [
  { id: "home", label: "Home" },
  { id: "intro", label: "Lời giới thiệu" },
  { id: "photos", label: "Ảnh hoạt động" },
  { id: "news", label: "Thông báo" },
  { id: "schedule", label: "Lịch học" },
  { id: "essays", label: "Bài viết" },
  { id: "bot", label: "Mint bot" },
];

const COPY_BATCH = 12;

/* Thời điểm Xuất bản xong gần nhất của từng mục, lưu ở bản Khách: KV publish/last/{mục}, chuỗi ISO.
   Không nằm dưới draft/ và không thuộc tiền tố dữ liệu của mục nào. Reset mục thì xoá; Backup giữ nguyên chuỗi này.
   (Chỉnh bởi Grok Bot (Coder) — 16/12/2026, dấu thời gian Xuất bản) */
export const PUBLISH_LAST_PREFIX = "publish/last/";
export const publishLastKey = (sectionId) => PUBLISH_LAST_PREFIX + sectionId;

const SECTION_PREFIX = {
  home: { r2: "site/", kv: "site/" },
  intro: { r2: "intro/", kv: "intro/" },
  photos: { r2: "activity/", kv: "activity/" },
  news: { r2: "", kv: "news/" },
  schedule: { r2: "", kv: "schedule/" },
  essays: { r2: "essays/", kv: "essays/" },
  bot: { r2: "", kv: "bot/" },
};

/** Mục xuất bản của một khoá logic (không có draft/). Không thuộc mục nào → null. */
export function sectionOfKey(bucket, key) {
  const name = String(key || "");
  for (const [id, spec] of Object.entries(SECTION_PREFIX)) {
    const prefix = bucket === "r2" ? spec.r2 : spec.kv;
    if (prefix && name.startsWith(prefix)) return id;
  }
  return null;
}

function linesOf(text) {
  return String(text || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

async function sha256(text) {
  const data = new TextEncoder().encode(String(text));
  const buf = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Dấu cho key chưa có trong dấu vân tay: khác chuỗi rỗng (vd. `bot/model2` rỗng = tắt model 2). */
const MISSING = "\u0000missing";

async function readKv(env, key, mode, overlay, missing = "") {
  if (overlay && Object.prototype.hasOwnProperty.call(overlay, key)) {
    const value = overlay[key];
    return value == null ? missing : String(value);
  }
  if (mode === "draft") {
    const draft = await env.MINT_DATA.get(DRAFT_PREFIX + key);
    if (draft != null) return String(draft);
  }
  const live = await env.MINT_DATA.get(key);
  return live == null ? missing : String(live);
}

async function readR2Text(env, key, mode) {
  if (mode === "draft") {
    const draft = await env.MINT_MEDIA.get(DRAFT_PREFIX + key);
    if (draft) return await draft.text();
  }
  const live = await env.MINT_MEDIA.get(key);
  if (!live) return null;
  return await live.text();
}

async function readText(env, r2Key, kvKey, mode, overlay, missing = "") {
  const fromR2 = await readR2Text(env, r2Key, mode);
  if (fromR2 != null) return fromR2;
  return readKv(env, kvKey, mode, overlay, missing);
}

async function etagOf(env, key, mode) {
  let head = null;
  if (mode === "draft") head = await env.MINT_MEDIA.head(DRAFT_PREFIX + key);
  if (!head) head = await env.MINT_MEDIA.head(key);
  if (!head) return "";
  return `${head.httpEtag || ""}:${head.size || 0}`;
}

async function listRaw(env, bucket, prefix) {
  const store = bucket === "r2" ? env.MINT_MEDIA : env.MINT_DATA;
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

async function fingerprint(env, sectionId, mode, overlay) {
  /* Thiếu ≠ rỗng (lỗi 3, 14/12/2026). Hai bên cùng thiếu thì vẫn trùng nhau. */
  const kv = (key) => readKv(env, key, mode, overlay, MISSING);
  const text = (r2Key, kvKey) => readText(env, r2Key, kvKey, mode, overlay, MISSING);
  const parts = [sectionId];
  if (sectionId === "news") parts.push(await kv("news/json"));
  if (sectionId === "schedule") parts.push(await kv("schedule/csv"));
  if (sectionId === "bot") {
    parts.push(await kv("bot/prompt"));
    parts.push(await kv("bot/model"));
    parts.push(await kv("bot/model2"));
  }
  if (sectionId === "home") {
    parts.push(await kv("site/appearance.json"));
    for (const key of ["site/hero.webp", "site/hero-landscape.webp", "site/hero-portrait.webp"]) {
      parts.push(key, await etagOf(env, key, mode));
    }
  }
  if (sectionId === "intro") {
    parts.push(await kv("intro/about"));
    parts.push(await kv("intro/message"));
    parts.push(await kv("intro/active"));
    parts.push(await kv("intro/media.json"));
    parts.push(await etagOf(env, "intro/portrait.webp", mode));
    parts.push(await etagOf(env, "intro/letter-bg.webp", mode));
  }
  if (sectionId === "photos") {
    const yearsText = await text("activity/_years.txt", "activity/years");
    parts.push(yearsText);
    for (const year of linesOf(yearsText)) {
      if (!/^\d{4}$/.test(year)) continue;
      const list = await text(`activity/${year}/_list.txt`, `activity/${year}/list`);
      parts.push(year, list);
      for (const name of list === MISSING ? [] : linesOf(list)) {
        parts.push(name, await etagOf(env, `activity/${year}/${name}`, mode));
      }
    }
  }
  if (sectionId === "essays") {
    const index = await text("essays/_index.json", "essays/index");
    parts.push(index);
    const ids = keptEssayIds(index);
    for (const id of ids || []) {
      const metaText = await text(`essays/${id}/_meta.json`, `essays/${id}/meta`);
      parts.push(id, metaText);
      let partsList = [];
      try {
        const meta = JSON.parse(metaText || "{}");
        if (Array.isArray(meta.parts)) partsList = meta.parts;
      } catch (error) {
        partsList = [];
      }
      for (const name of partsList) {
        parts.push(String(name), await etagOf(env, `essays/${id}/${name}`, mode));
      }
    }
  }
  return sha256(parts.join("\n"));
}

/**
 * Khoá KV đã biết của từng mục: đọc thẳng draft/<key> (KV list chậm cập nhật ~60s sau ghi).
 * (Chỉnh bởi Grok Bot (Coder) — 14/12/2026, «có nháp» = «có thay đổi»)
 */
const KNOWN_KV = {
  home: ["site/appearance.json"],
  intro: ["intro/about", "intro/message", "intro/active", "intro/media.json"],
  photos: ["activity/years"],
  news: ["news/json"],
  schedule: ["schedule/csv"],
  essays: ["essays/index"],
  bot: ["bot/prompt", "bot/model", "bot/model2"],
};

/** R2 cố định (fingerprint): chép/xóa/đếm chủ động khi KV list chậm hoặc list ghost. */
const KNOWN_R2 = {
  home: ["site/hero.webp", "site/hero-landscape.webp", "site/hero-portrait.webp"],
  intro: ["intro/portrait.webp", "intro/letter-bg.webp"],
};

async function r2DraftExists(env, fullKey) {
  if (await env.MINT_MEDIA.head(fullKey)) return true;
  return Boolean(await env.MINT_MEDIA.get(fullKey));
}

async function kvDraftExists(env, fullKey) {
  return (await env.MINT_DATA.get(fullKey)) != null;
}

/** Tên khoá draft/ thật sự còn tồn tại (list + KNOWN, xác nhận bằng get/head). */
export async function sectionDraftKeyNames(env, sectionId) {
  const spec = SECTION_PREFIX[sectionId];
  const keys = new Set();
  if (spec.r2) {
    for (const full of await listRaw(env, "r2", DRAFT_PREFIX + spec.r2)) {
      if (await r2DraftExists(env, full)) keys.add(full);
    }
  }
  if (spec.kv) {
    for (const full of await listRaw(env, "kv", DRAFT_PREFIX + spec.kv)) {
      if (await kvDraftExists(env, full)) keys.add(full);
    }
  }
  for (const logical of KNOWN_KV[sectionId] || []) {
    const full = DRAFT_PREFIX + logical;
    if (await kvDraftExists(env, full)) keys.add(full);
  }
  for (const logical of KNOWN_R2[sectionId] || []) {
    const full = DRAFT_PREFIX + logical;
    if (await r2DraftExists(env, full)) keys.add(full);
  }
  return [...keys].sort();
}

/** Số khoá draft/ của một mục. */
async function sectionDraftKeys(env, sectionId) {
  return (await sectionDraftKeyNames(env, sectionId)).length;
}

/**
 * Trạng thái xuất bản: mục «có thay đổi» khi và chỉ khi còn ít nhất một khoá draft/ của mục đó.
 * Không so nội dung nháp với Khách nữa (sửa rồi sửa lại như cũ vẫn là có thay đổi).
 * Nút Xuất bản, nhãn từng mục và câu hỏi «Bỏ bản nháp…» của Bảo trì đều dùng hàm này.
 */
export async function publishStatus(env) {
  const sections = [];
  for (const section of PUBLISH_SECTIONS) {
    const names = await sectionDraftKeyNames(env, section.id);
    sections.push({
      id: section.id,
      label: section.label,
      changed: names.length > 0,
      draftKeys: names.length,
      draftKeyNames: names,
    });
  }
  return {
    dirty: sections.some((section) => section.changed),
    sections,
  };
}

async function copyOne(env, key) {
  const src = await env.MINT_MEDIA.get(DRAFT_PREFIX + key);
  if (!src) return;
  const bytes = await src.arrayBuffer();
  await env.MINT_MEDIA.put(key, bytes, { httpMetadata: src.httpMetadata });
}

async function copyKvPrefix(env, prefix, sectionId) {
  const written = {};
  const copied = new Set();
  const keys = await listRaw(env, "kv", DRAFT_PREFIX + prefix);
  for (const full of keys) {
    if (!full.startsWith(DRAFT_PREFIX)) continue;
    const logical = full.slice(DRAFT_PREFIX.length);
    const value = await env.MINT_DATA.get(full);
    if (value == null) continue;
    copied.add(full);
    written[logical] = String(value);
    await env.MINT_DATA.put(logical, value);
  }
  for (const logical of KNOWN_KV[sectionId] || []) {
    if (prefix && !logical.startsWith(prefix)) continue;
    const full = DRAFT_PREFIX + logical;
    if (copied.has(full)) continue;
    const value = await env.MINT_DATA.get(full);
    if (value == null) continue;
    copied.add(full);
    written[logical] = String(value);
    await env.MINT_DATA.put(logical, value);
  }
  return written;
}

async function deleteKeys(env, bucket, keys) {
  const store = bucket === "r2" ? env.MINT_MEDIA : env.MINT_DATA;
  for (const key of keys) {
    await store.delete(key);
  }
}

async function draftR2LogicalKeys(env, sectionId) {
  const spec = SECTION_PREFIX[sectionId];
  const logical = new Set();
  if (spec.r2) {
    for (const full of await listRaw(env, "r2", DRAFT_PREFIX + spec.r2)) {
      if (await r2DraftExists(env, full)) logical.add(full.slice(DRAFT_PREFIX.length));
    }
  }
  for (const key of KNOWN_R2[sectionId] || []) {
    if (await r2DraftExists(env, DRAFT_PREFIX + key)) logical.add(key);
  }
  return [...logical].filter((key) => key !== HIDDEN_KEY).sort(compareCopyKeys);
}

async function commitSection(env, sectionId) {
  const spec = SECTION_PREFIX[sectionId];
  const written = spec.kv ? await copyKvPrefix(env, spec.kv, sectionId) : {};
  if (sectionId === "photos") {
    await deletePhotoOrphans(env);
    await deletePhotoKvOrphans(env);
  }
  if (sectionId === "essays") {
    await deleteEssayOrphans(env);
    /* Bài đã xoá khỏi index Khách → bỏ khỏi danh sách bài ẩn. (Chỉnh bởi Grok Bot (Coder) — 15/12/2026) */
    const index = await readText(env, "essays/_index.json", "essays/index", "live");
    if (index !== "") await pruneHidden(env, keptEssayIds(index));
  }
  if (spec.r2) {
    const toDeleteR2 = new Set(await listRaw(env, "r2", DRAFT_PREFIX + spec.r2));
    for (const logical of KNOWN_R2[sectionId] || []) toDeleteR2.add(DRAFT_PREFIX + logical);
    await deleteKeys(env, "r2", [...toDeleteR2]);
  }
  if (spec.kv) {
    const toDeleteKv = new Set(await listRaw(env, "kv", DRAFT_PREFIX + spec.kv));
    for (const logical of KNOWN_KV[sectionId] || []) {
      if (spec.kv && !logical.startsWith(spec.kv)) continue;
      toDeleteKv.add(DRAFT_PREFIX + logical);
    }
    await deleteKeys(env, "kv", [...toDeleteKv]);
  }
  await env.MINT_DATA.delete(`publish/progress/${sectionId}`);
  return written;
}

async function deletePhotoOrphans(env) {
  const yearsText = await readText(env, "activity/_years.txt", "activity/years", "live");
  const years = new Set(linesOf(yearsText).filter((year) => /^\d{4}$/.test(year)));
  const keep = new Set(["activity/_years.txt"]);
  for (const year of years) {
    keep.add(`activity/${year}/_list.txt`);
    const list = await readText(env, `activity/${year}/_list.txt`, `activity/${year}/list`, "live");
    for (const name of linesOf(list)) keep.add(`activity/${year}/${name}`);
  }
  const live = await listRaw(env, "r2", "activity/");
  for (const key of live) {
    if (!keep.has(key)) await env.MINT_MEDIA.delete(key);
  }
}

/** List KV không còn năm thì xoá (khoá meta cũ nếu còn sót cũng bị dọn). Không thì lần đọc sau chép KV ngược lại R2. */
async function deletePhotoKvOrphans(env) {
  const yearsText = await readText(env, "activity/_years.txt", "activity/years", "live");
  const years = new Set(linesOf(yearsText).filter((year) => /^\d{4}$/.test(year)));
  const keep = new Set(["activity/years"]);
  for (const year of years) {
    keep.add(`activity/${year}/list`);
  }
  const live = await listRaw(env, "kv", "activity/");
  for (const key of live) {
    if (key.startsWith(DRAFT_PREFIX)) continue;
    if (!keep.has(key)) await env.MINT_DATA.delete(key);
  }
}

async function deleteEssayOrphans(env) {
  const index = await readText(env, "essays/_index.json", "essays/index", "live");
  const live = await listRaw(env, "r2", "essays/");
  const orphans = orphanEssayStorageKeys(index, live);
  if (orphans) {
    for (const key of orphans) await env.MINT_MEDIA.delete(key);
  }
  /* Meta KV (`essays/{id}/meta`, ghi kèm khi Lưu) của bài không còn trong index cũng xoá.
     Không thì bảo trì / lần đọc sau chép KV ngược R2 và bài đã xoá sống lại. */
  const liveKv = (await listRaw(env, "kv", "essays/")).filter((key) => !key.startsWith(DRAFT_PREFIX));
  const kvOrphans = orphanEssayStorageKeys(index, liveKv);
  if (kvOrphans) {
    for (const key of kvOrphans) await env.MINT_DATA.delete(key);
  }
  const ids = keptEssayIds(index);
  if (!ids) return;
  for (const id of ids) {
    const metaText = await readText(env, `essays/${id}/_meta.json`, `essays/${id}/meta`, "live");
    let parts = null;
    try {
      const meta = JSON.parse(metaText || "{}");
      if (Array.isArray(meta.parts)) parts = new Set(meta.parts.map((name) => String(name)));
    } catch (error) {
      parts = null;
    }
    if (!parts) continue;
    const folder = await listRaw(env, "r2", `essays/${id}/`);
    for (const key of folder) {
      const name = key.slice(`essays/${id}/`.length);
      if (name === "_meta.json") continue;
      if (!parts.has(name)) await env.MINT_MEDIA.delete(key);
    }
  }
}

/**
 * Thứ tự chép khi Xuất bản: media/phần bài trước, rồi _list.txt/_meta.json, cuối cùng _years.txt/_index.json.
 * Đứt giữa chừng thì Khách chỉ có file mới chưa ai trỏ tới, không có list/index trỏ tới file chưa chép.
 * (Chỉnh bởi Grok Bot (Coder) — 16/12/2026)
 */
export function copyKeyRank(key) {
  const k = String(key || "");
  if (/(^|\/)_years\.txt$/.test(k) || /(^|\/)_index\.json$/.test(k)) return 3;
  if (/(^|\/)_list\.txt$/.test(k) || /(^|\/)_meta\.json$/.test(k)) return 2;
  return 1;
}

export function compareCopyKeys(a, b) {
  const d = copyKeyRank(a) - copyKeyRank(b);
  if (d) return d;
  return a < b ? -1 : a > b ? 1 : 0;
}

export async function publishStep(env, sectionId) {
  const known = PUBLISH_SECTIONS.some((section) => section.id === sectionId);
  if (!known) return { error: "unknown_section" };
  const spec = SECTION_PREFIX[sectionId];
  const draftsBefore = await sectionDraftKeyNames(env, sectionId);
  const progressKey = `publish/progress/${sectionId}`;
  let progress = null;
  const stored = await env.MINT_DATA.get(progressKey);
  if (stored) {
    try {
      progress = JSON.parse(stored);
    } catch (error) {
      progress = null;
    }
    if (!progress || !Array.isArray(progress.keys)) progress = null;
  }
  if (!progress) {
    progress = {
      /* essays/_hidden.json chỉ có ở Khách: Xuất bản không bao giờ chép đè (kể cả khi lỡ có bản draft/). */
      keys: await draftR2LogicalKeys(env, sectionId),
      index: 0,
    };
  }
  const end = Math.min(progress.keys.length, progress.index + COPY_BATCH);
  for (let i = progress.index; i < end; i += 1) {
    await copyOne(env, progress.keys[i]);
  }
  progress.index = end;
  if (progress.index < progress.keys.length) {
    await env.MINT_DATA.put(progressKey, JSON.stringify(progress));
    return { section: sectionId, done: false };
  }
  const written = await commitSection(env, sectionId);
  await env.MINT_DATA.put(publishLastKey(sectionId), new Date().toISOString());
  const expectHash = await fingerprint(env, sectionId, "live", written);
  return {
    section: sectionId,
    done: true,
    fingerprint: expectHash,
    noop: draftsBefore.length === 0,
  };
}

/** Đọc bản khách lúc này đã trùng dấu vừa ghi chưa. */
export async function publishReady(env, sectionId, expectHash) {
  if (!sectionKnown(sectionId)) return { error: "unknown_section" };
  const live = await fingerprint(env, sectionId, "live");
  return { section: sectionId, ready: live === String(expectHash || "") };
}

export function sectionKnown(sectionId) {
  return PUBLISH_SECTIONS.some((section) => section.id === sectionId);
}
