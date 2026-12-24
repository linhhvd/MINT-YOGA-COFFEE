import assert from "node:assert/strict";
import test from "node:test";
import { createDraftEnv } from "./draft-store.mjs";
import { publishReady, publishStatus, publishStep, sectionDraftKeyNames } from "./publish.mjs";

function memoryKv() {
  const data = new Map();
  return {
    data,
    async get(key) {
      return data.has(key) ? data.get(key) : null;
    },
    async put(key, value) {
      data.set(key, String(value));
    },
    async delete(key) {
      data.delete(key);
    },
    async list({ prefix = "" } = {}) {
      const keys = [...data.keys()].filter((key) => key.startsWith(prefix)).map((name) => ({ name }));
      return { keys, list_complete: true };
    },
  };
}

function memoryObject(bytes, etag) {
  const body = typeof bytes === "string" ? new TextEncoder().encode(bytes) : bytes;
  return {
    httpEtag: etag,
    size: body.byteLength,
    httpMetadata: { contentType: "image/webp" },
    async text() {
      return new TextDecoder().decode(body);
    },
    async arrayBuffer() {
      return body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength);
    },
  };
}

function memoryR2() {
  const data = new Map();
  return {
    data,
    async get(key) {
      return data.has(key) ? data.get(key) : null;
    },
    async head(key) {
      return data.has(key) ? data.get(key) : null;
    },
    async put(key, value, opts) {
      const bytes = value instanceof ArrayBuffer ? new Uint8Array(value) : new TextEncoder().encode(String(value));
      data.set(
        key,
        memoryObject(bytes, opts && opts.httpMetadata && opts.httpMetadata.etag ? opts.httpMetadata.etag : `e-${key}-${bytes.byteLength}`)
      );
    },
    async delete(key) {
      data.delete(key);
    },
    async list({ prefix = "" } = {}) {
      const objects = [...data.keys()].filter((key) => key.startsWith(prefix)).map((key) => ({ key }));
      return { objects, truncated: false };
    },
  };
}

function env() {
  return { MINT_DATA: memoryKv(), MINT_MEDIA: memoryR2() };
}

test("chưa sửa thì nháp trùng bản khách", async () => {
  const live = env();
  await live.MINT_DATA.put("news/json", '{"items":[]}');
  const status = await publishStatus(live);
  const news = status.sections.find((section) => section.id === "news");
  assert.equal(news.changed, false);
  assert.equal(status.dirty, false);
});

test("Lưu nháp không đụng bản khách, xuất bản rồi thì trùng", async () => {
  const live = env();
  await live.MINT_DATA.put("news/json", "cu");
  const draft = createDraftEnv(live);
  await draft.MINT_DATA.put("news/json", "moi");
  assert.equal(await live.MINT_DATA.get("news/json"), "cu");
  assert.equal(await live.MINT_DATA.get("draft/news/json"), "moi");
  let status = await publishStatus(live);
  assert.equal(status.sections.find((section) => section.id === "news").changed, true);
  const step = await publishStep(live, "news");
  assert.equal(step.done, true);
  assert.equal(typeof step.fingerprint, "string");
  assert.equal(step.fingerprint.length, 64);
  assert.equal((await publishReady(live, "news", step.fingerprint)).ready, true);
  await live.MINT_DATA.put("news/json", "cu");
  assert.equal((await publishReady(live, "news", step.fingerprint)).ready, false);
  await live.MINT_DATA.put("news/json", "moi");
  assert.equal(await live.MINT_DATA.get("news/json"), "moi");
  assert.equal(await live.MINT_DATA.get("draft/news/json"), null);
  status = await publishStatus(live);
  assert.equal(status.sections.find((section) => section.id === "news").changed, false);
});

test("xuất bản ảnh xóa file không còn trong list nháp", async () => {
  const live = env();
  await live.MINT_MEDIA.put("activity/_years.txt", "2024\n");
  await live.MINT_MEDIA.put("activity/2024/_list.txt", "a.webp\n");
  await live.MINT_MEDIA.put("activity/2024/a.webp", "old-bytes");
  const draft = createDraftEnv(live);
  await draft.MINT_MEDIA.put("activity/_years.txt", "2024\n");
  await draft.MINT_MEDIA.put("activity/2024/_list.txt", "b.webp\n");
  await draft.MINT_MEDIA.put("activity/2024/b.webp", "new-bytes");
  let guard = 0;
  let step = { done: false };
  while (!step.done && guard < 10) {
    step = await publishStep(live, "photos");
    guard += 1;
  }
  assert.equal(step.done, true);
  assert.equal(await (await live.MINT_MEDIA.get("activity/2024/_list.txt")).text(), "b.webp\n");
  assert.equal(await live.MINT_MEDIA.get("activity/2024/a.webp"), null);
  assert.ok(await live.MINT_MEDIA.get("activity/2024/b.webp"));
  const status = await publishStatus(live);
  assert.equal(status.sections.find((section) => section.id === "photos").changed, false);
});

test("xuất bản ảnh xoá list KV của năm đã gỡ", async () => {
  const live = env();
  await live.MINT_MEDIA.put("activity/_years.txt", "2026\n");
  await live.MINT_MEDIA.put("activity/2026/_list.txt", "0001.jpg\n");
  await live.MINT_MEDIA.put("activity/2026/0001.jpg", "bytes");
  await live.MINT_DATA.put("activity/years", "2026\n");
  await live.MINT_DATA.put("activity/2026/list", "0001.jpg\n");
  const draft = createDraftEnv(live);
  await draft.MINT_MEDIA.put("activity/_years.txt", "");
  await draft.MINT_MEDIA.delete("activity/2026/_list.txt");
  await draft.MINT_MEDIA.delete("activity/2026/0001.jpg");
  await draft.MINT_DATA.put("activity/years", "");
  await draft.MINT_DATA.delete("activity/2026/list");
  let guard = 0;
  let step = { done: false };
  while (!step.done && guard < 10) {
    step = await publishStep(live, "photos");
    guard += 1;
  }
  assert.equal(step.done, true);
  assert.equal(await (await live.MINT_MEDIA.get("activity/_years.txt")).text(), "");
  assert.equal(await live.MINT_MEDIA.get("activity/2026/_list.txt"), null);
  assert.equal(await live.MINT_MEDIA.get("activity/2026/0001.jpg"), null);
  assert.equal(await live.MINT_DATA.get("activity/years"), "");
  assert.equal(await live.MINT_DATA.get("activity/2026/list"), null);
  assert.equal(await live.MINT_DATA.get("draft/activity/2026/list"), null);
});

test("origin phân biệt nháp và bản khách", async () => {
  const live = env();
  await live.MINT_DATA.put("news/json", "cu");
  await live.MINT_MEDIA.put("activity/2024/a.webp", "bytes");
  const draft = createDraftEnv(live);
  assert.equal(await draft.MINT_DATA.origin("news/json"), "live");
  assert.equal(await draft.MINT_MEDIA.origin("activity/2024/a.webp"), "live");
  await draft.MINT_DATA.put("news/json", "moi");
  assert.equal(await draft.MINT_DATA.origin("news/json"), "draft");
  assert.equal(await live.MINT_DATA.get("news/json"), "cu");
});

test("đọc nháp thiếu thì thấy bản khách", async () => {
  const live = env();
  await live.MINT_DATA.put("schedule/csv", "sang");
  const draft = createDraftEnv(live);
  assert.equal(await draft.MINT_DATA.get("schedule/csv"), "sang");
});

function kvListOmitsDraft() {
  const base = memoryKv();
  return {
    ...base,
    async list() {
      return { keys: [], list_complete: true };
    },
  };
}

function r2ListWithGhost() {
  const base = memoryR2();
  const ghostKey = "draft/intro/letter-bg.webp";
  return {
    ...base,
    async list({ prefix = "" } = {}) {
      if (prefix === "draft/intro/") {
        return { objects: [{ key: ghostKey }], truncated: false };
      }
      return base.list({ prefix });
    },
  };
}

test("KNOWN_KV chưa lọt list vẫn chép và xóa nháp khi xuất bản", async () => {
  const live = { MINT_DATA: kvListOmitsDraft(), MINT_MEDIA: memoryR2() };
  await live.MINT_DATA.put("intro/active", "about");
  await live.MINT_DATA.put("draft/intro/active", "message");
  const before = await publishStatus(live);
  assert.equal(before.sections.find((section) => section.id === "intro").changed, true);
  const step = await publishStep(live, "intro");
  assert.equal(step.done, true);
  assert.equal(step.noop, false);
  assert.equal(await live.MINT_DATA.get("intro/active"), "message");
  assert.equal(await live.MINT_DATA.get("draft/intro/active"), null);
  const after = await publishStatus(live);
  assert.equal(after.sections.find((section) => section.id === "intro").changed, false);
});

test("list ghost R2 không tính là còn nháp", async () => {
  const live = { MINT_DATA: memoryKv(), MINT_MEDIA: r2ListWithGhost() };
  const names = await sectionDraftKeyNames(live, "intro");
  assert.deepEqual(names, []);
  const status = await publishStatus(live);
  assert.equal(status.sections.find((section) => section.id === "intro").changed, false);
});
