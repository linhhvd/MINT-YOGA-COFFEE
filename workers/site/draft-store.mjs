/** Bản nháp nằm cạnh bản khách, tiền tố `draft/`. Đọc nháp thiếu thì lấy bản khách. Ghi chỉ vào nháp. */

export const DRAFT_PREFIX = "draft/";

async function listEvery(listFn, prefix) {
  const keys = [];
  let cursor;
  do {
    const page = await listFn({ prefix, cursor, limit: 1000 });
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

export function createDraftEnv(env) {
  const kv = env && env.MINT_DATA;
  const r2 = env && env.MINT_MEDIA;
  return {
    ...env,
    __draft: true,
    MINT_DATA: wrapKv(kv),
    MINT_MEDIA: wrapR2(r2),
  };
}

function wrapKv(kv) {
  if (!kv) return kv;
  return {
    async get(key) {
      const draft = await kv.get(DRAFT_PREFIX + key);
      if (draft != null) return draft;
      return kv.get(key);
    },
    async put(key, value) {
      return kv.put(DRAFT_PREFIX + key, value);
    },
    async delete(key) {
      return kv.delete(DRAFT_PREFIX + key);
    },
    async origin(key) {
      const draft = await kv.get(DRAFT_PREFIX + key);
      if (draft != null) return "draft";
      const live = await kv.get(key);
      return live == null ? "missing" : "live";
    },
    async list(opts = {}) {
      const logical = String(opts.prefix || "");
      const live = await listEvery((q) => kv.list(q), logical);
      const draft = await listEvery((q) => kv.list(q), DRAFT_PREFIX + logical);
      const names = new Set(live);
      for (const name of draft) {
        if (name.startsWith(DRAFT_PREFIX)) names.add(name.slice(DRAFT_PREFIX.length));
      }
      return {
        keys: [...names].map((name) => ({ name })),
        list_complete: true,
      };
    },
  };
}

function wrapR2(r2) {
  if (!r2) return r2;
  return {
    async get(key) {
      const draft = await r2.get(DRAFT_PREFIX + key);
      if (draft) return draft;
      return r2.get(key);
    },
    async head(key) {
      const draft = await r2.head(DRAFT_PREFIX + key);
      if (draft) return draft;
      return r2.head(key);
    },
    async put(key, value, opts) {
      return r2.put(DRAFT_PREFIX + key, value, opts);
    },
    async delete(key) {
      return r2.delete(DRAFT_PREFIX + key);
    },
    async origin(key) {
      const draft = await r2.get(DRAFT_PREFIX + key);
      if (draft) return "draft";
      const live = await r2.get(key);
      return live ? "live" : "missing";
    },
    async list(opts = {}) {
      const logical = String(opts.prefix || "");
      const live = await listEvery((q) => r2.list(q), logical);
      const draft = await listEvery((q) => r2.list(q), DRAFT_PREFIX + logical);
      const names = new Set(live);
      for (const name of draft) {
        if (name.startsWith(DRAFT_PREFIX)) names.add(name.slice(DRAFT_PREFIX.length));
      }
      return {
        objects: [...names].map((key) => ({ key })),
        truncated: false,
      };
    },
  };
}
