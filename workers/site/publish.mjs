/** Xuất bản: chép nháp đè bản khách theo từng mục, rồi xóa nháp của mục đó. */

import { DRAFT_PREFIX } from "./draft-store.mjs";
import { keptEssayIds, orphanEssayStorageKeys } from "./essay-cleanup.mjs";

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

const SECTION_PREFIX = {
  home: { r2: "site/", kv: "site/" },
  intro: { r2: "intro/", kv: "intro/" },
  photos: { r2: "activity/", kv: "activity/" },
  news: { r2: "", kv: "news/" },
  schedule: { r2: "", kv: "schedule/" },
  essays: { r2: "essays/", kv: "essays/" },
  bot: { r2: "", kv: "bot/" },
};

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

async function readKv(env, key, mode) {
  if (mode === "draft") {
    const draft = await env.MINT_DATA.get(DRAFT_PREFIX + key);
    if (draft != null) return String(draft);
  }
  const live = await env.MINT_DATA.get(key);
  return live == null ? "" : String(live);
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

async function readText(env, r2Key, kvKey, mode) {
  const fromR2 = await readR2Text(env, r2Key, mode);
  if (fromR2 != null) return fromR2;
  return readKv(env, kvKey, mode);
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

async function fingerprint(env, sectionId, mode) {
  const parts = [sectionId];
  if (sectionId === "news") parts.push(await readKv(env, "news/json", mode));
  if (sectionId === "schedule") parts.push(await readKv(env, "schedule/csv", mode));
  if (sectionId === "bot") {
    parts.push(await readKv(env, "bot/prompt", mode));
    parts.push(await readKv(env, "bot/model", mode));
    parts.push(await readKv(env, "bot/model2", mode));
  }
  if (sectionId === "home") {
    parts.push(await readKv(env, "site/appearance.json", mode));
    for (const key of ["site/hero.webp", "site/hero-landscape.webp", "site/hero-portrait.webp"]) {
      parts.push(key, await etagOf(env, key, mode));
    }
  }
  if (sectionId === "intro") {
    parts.push(await readKv(env, "intro/about", mode));
    parts.push(await readKv(env, "intro/message", mode));
    parts.push(await readKv(env, "intro/active", mode));
    parts.push(await readKv(env, "intro/media.json", mode));
    parts.push(await etagOf(env, "intro/portrait.jpg", mode));
    parts.push(await etagOf(env, "intro/letter-bg.webp", mode));
  }
  if (sectionId === "photos") {
    const yearsText = await readText(env, "activity/_years.txt", "activity/years", mode);
    parts.push(yearsText);
    for (const year of linesOf(yearsText)) {
      if (!/^\d{4}$/.test(year)) continue;
      const list = await readText(env, `activity/${year}/_list.txt`, `activity/${year}/list`, mode);
      const meta = await readText(env, `activity/${year}/_meta.json`, `activity/${year}/meta`, mode);
      parts.push(year, list, meta);
      for (const name of linesOf(list)) {
        parts.push(name, await etagOf(env, `activity/${year}/${name}`, mode));
      }
    }
  }
  if (sectionId === "essays") {
    const index = await readText(env, "essays/_index.json", "essays/index", mode);
    parts.push(index);
    const ids = keptEssayIds(index);
    for (const id of ids || []) {
      const metaText = await readText(env, `essays/${id}/_meta.json`, `essays/${id}/meta`, mode);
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

export async function publishStatus(env) {
  const sections = [];
  for (const section of PUBLISH_SECTIONS) {
    const published = await fingerprint(env, section.id, "live");
    const draft = await fingerprint(env, section.id, "draft");
    sections.push({
      id: section.id,
      label: section.label,
      changed: published !== draft,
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

async function copyKvPrefix(env, prefix) {
  const keys = await listRaw(env, "kv", DRAFT_PREFIX + prefix);
  for (const full of keys) {
    if (!full.startsWith(DRAFT_PREFIX)) continue;
    const logical = full.slice(DRAFT_PREFIX.length);
    const value = await env.MINT_DATA.get(full);
    if (value == null) continue;
    await env.MINT_DATA.put(logical, value);
  }
}

async function deleteKeys(env, bucket, keys) {
  const store = bucket === "r2" ? env.MINT_MEDIA : env.MINT_DATA;
  for (const key of keys) {
    await store.delete(key);
  }
}

async function commitSection(env, sectionId) {
  const spec = SECTION_PREFIX[sectionId];
  if (spec.kv) await copyKvPrefix(env, spec.kv);
  if (sectionId === "photos") await deletePhotoOrphans(env);
  if (sectionId === "essays") await deleteEssayOrphans(env);
  if (spec.r2) {
    const draftKeys = await listRaw(env, "r2", DRAFT_PREFIX + spec.r2);
    await deleteKeys(env, "r2", draftKeys);
  }
  if (spec.kv) {
    const draftKv = await listRaw(env, "kv", DRAFT_PREFIX + spec.kv);
    await deleteKeys(env, "kv", draftKv);
  }
  await env.MINT_DATA.delete(`publish/progress/${sectionId}`);
}

async function deletePhotoOrphans(env) {
  const yearsText = await readText(env, "activity/_years.txt", "activity/years", "live");
  const years = new Set(linesOf(yearsText).filter((year) => /^\d{4}$/.test(year)));
  const keep = new Set(["activity/_years.txt"]);
  for (const year of years) {
    keep.add(`activity/${year}/_list.txt`);
    keep.add(`activity/${year}/_meta.json`);
    const list = await readText(env, `activity/${year}/_list.txt`, `activity/${year}/list`, "live");
    for (const name of linesOf(list)) keep.add(`activity/${year}/${name}`);
  }
  const live = await listRaw(env, "r2", "activity/");
  for (const key of live) {
    if (!keep.has(key)) await env.MINT_MEDIA.delete(key);
  }
}

async function deleteEssayOrphans(env) {
  const index = await readText(env, "essays/_index.json", "essays/index", "live");
  const live = await listRaw(env, "r2", "essays/");
  const orphans = orphanEssayStorageKeys(index, live);
  if (orphans) {
    for (const key of orphans) await env.MINT_MEDIA.delete(key);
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

export async function publishStep(env, sectionId) {
  const known = PUBLISH_SECTIONS.some((section) => section.id === sectionId);
  if (!known) return { error: "unknown_section" };
  const spec = SECTION_PREFIX[sectionId];
  const progressKey = `publish/progress/${sectionId}`;
  let progress = null;
  const stored = await env.MINT_DATA.get(progressKey);
  if (stored) {
    try {
      progress = JSON.parse(stored);
    } catch (error) {
      progress = null;
    }
  }
  if (!progress) {
    const keys = spec.r2 ? await listRaw(env, "r2", DRAFT_PREFIX + spec.r2) : [];
    progress = {
      keys: keys
        .filter((key) => key.startsWith(DRAFT_PREFIX))
        .map((key) => key.slice(DRAFT_PREFIX.length))
        .sort(),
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
  await commitSection(env, sectionId);
  return { section: sectionId, done: true };
}

export function sectionKnown(sectionId) {
  return PUBLISH_SECTIONS.some((section) => section.id === sectionId);
}
