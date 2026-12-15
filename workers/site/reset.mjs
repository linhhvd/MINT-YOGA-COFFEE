/**
 * Reset từng mục quản lý: xóa sạch Nháp + Khách trong R2 và KV, đưa bộ đếm về đầu.
 * Chỉ admin full quyền (ADMIN_BOT_LOGIN) gọi được — kiểm tra ở api.js.
 *  - Chạy trên env gốc, không bọc nháp.
 *  - Thứ tự: [sao lưu] → xóa draft/ → xóa Khách → index bài + bộ đếm {next:1} + dọn publish/progress.
 *  - Chia bước: mỗi lần gọi làm tối đa BUDGET thao tác rồi trả done=false; client gọi tiếp.
 *  - Khoá KV reset/state: còn khoá thì mọi lệnh ghi khác trả 409 reset_running; lần sau gọi tiếp được.
 *  - Sao lưu: chép mọi object R2 và giá trị KV của mục được chọn, cả Khách lẫn draft/, vào
 *    R2 backup/{YYYYMMDD-HHMMSS}/r2/{khoá} và backup/{…}/kv/{khoá}, cuối cùng manifest.json.
 *    Lỗi bất kỳ bước sao lưu → bỏ khoá, không xóa gì.
 *  - Không bao giờ chạm backup/ (không mục nào có tiền tố backup/).
 * (Chỉnh bởi Grok Bot (Coder) — 16/12/2026, Reset)
 */

import { DRAFT_PREFIX } from "./draft-store.mjs";
import { counterKey } from "./counters.mjs";

export const RESET_STATE_KEY = "reset/state";
export const RESET_LAST_KEY = "reset/last";
export const BACKUP_PREFIX = "backup/";
const BUDGET = 40;
const JSON_TYPE = "application/json; charset=utf-8";

export const RESET_SECTIONS = {
  home: { label: "Home", r2: ["site/"], kv: ["site/"], counters: [] },
  intro: { label: "Lời giới thiệu", r2: ["intro/"], kv: ["intro/"], counters: [] },
  photos: { label: "Ảnh hoạt động", r2: ["activity/"], kv: ["activity/"], counters: ["photo"] },
  news: { label: "Thông báo", r2: [], kv: ["news/"], counters: [] },
  schedule: { label: "Lịch học", r2: [], kv: ["schedule/"], counters: [] },
  essays: { label: "Bài viết", r2: ["essays/"], kv: ["essays/"], counters: ["essay", "essay-image", "essay-text"] },
  bot: { label: "Mint bot", r2: [], kv: ["bot/"], counters: [] },
};
export const RESET_ORDER = ["home", "intro", "photos", "news", "schedule", "essays", "bot"];

/** backup stamp giờ VN: 20261216-051530. */
export function backupStamp(now) {
  const d = new Date(Number(now) + 7 * 60 * 60 * 1000);
  const p = (n) => String(n).padStart(2, "0");
  return d.getUTCFullYear() + p(d.getUTCMonth() + 1) + p(d.getUTCDate()) + "-" + p(d.getUTCHours()) + p(d.getUTCMinutes()) + p(d.getUTCSeconds());
}

export function normalizeSections(list) {
  const want = new Set((Array.isArray(list) ? list : []).map(String));
  return RESET_ORDER.filter((id) => want.has(id));
}

/** Danh sách việc theo thứ tự. */
export function resetTasks(sections, withBackup) {
  const tasks = [];
  if (withBackup) {
    for (const id of sections) {
      const spec = RESET_SECTIONS[id];
      for (const p of spec.r2) for (const prefix of [DRAFT_PREFIX + p, p]) tasks.push({ kind: "backup", store: "r2", prefix, section: id });
      for (const p of spec.kv) for (const prefix of [DRAFT_PREFIX + p, p]) tasks.push({ kind: "backup", store: "kv", prefix, section: id });
    }
    tasks.push({ kind: "manifest" });
  }
  for (const id of sections) {
    const spec = RESET_SECTIONS[id];
    for (const p of spec.r2) tasks.push({ kind: "delete", store: "r2", prefix: DRAFT_PREFIX + p, section: id });
    for (const p of spec.kv) tasks.push({ kind: "delete", store: "kv", prefix: DRAFT_PREFIX + p, section: id });
  }
  for (const id of sections) {
    const spec = RESET_SECTIONS[id];
    for (const p of spec.r2) tasks.push({ kind: "delete", store: "r2", prefix: p, section: id });
    for (const p of spec.kv) tasks.push({ kind: "delete", store: "kv", prefix: p, section: id });
  }
  tasks.push({ kind: "finalize" });
  return tasks;
}

async function readState(env) {
  const raw = await env.MINT_DATA.get(RESET_STATE_KEY);
  if (raw == null) return null;
  try {
    const s = JSON.parse(String(raw));
    return s && Array.isArray(s.tasks) ? s : null;
  } catch (error) {
    return null;
  }
}

export async function resetRunning(env) {
  if (!env || !env.MINT_DATA) return false;
  return (await env.MINT_DATA.get(RESET_STATE_KEY)) != null;
}

export async function resetStatus(env) {
  const state = await readState(env);
  const lastRaw = await env.MINT_DATA.get(RESET_LAST_KEY);
  let last = null;
  try {
    last = lastRaw == null ? null : JSON.parse(String(lastRaw));
  } catch (error) {
    last = null;
  }
  return {
    running: Boolean(state),
    sections: state ? state.sections : [],
    backup: state ? state.backup : null,
    step: state ? state.t : 0,
    steps: state ? state.tasks.length : 0,
    last,
  };
}

/** Bắt đầu reset. Đang có reset dở → 409 reset_running. */
export async function startReset(env, opts = {}) {
  const sections = normalizeSections(opts.sections);
  if (!sections.length) return { error: "no_sections" };
  if (await readState(env)) return { error: "reset_running" };
  const now = opts.now != null ? Number(opts.now) : Date.now();
  const withBackup = Boolean(opts.backup);
  const state = {
    sections,
    login: String(opts.login || ""),
    startedAt: new Date(now).toISOString(),
    backup: withBackup ? BACKUP_PREFIX + backupStamp(now) + "/" : null,
    tasks: resetTasks(sections, withBackup),
    t: 0,
    cursor: null,
    after: "",
    counts: { backupR2: 0, backupKv: 0, deleted: {} },
  };
  await env.MINT_DATA.put(RESET_STATE_KEY, JSON.stringify(state));
  return stepReset(env, opts);
}

async function listPage(env, store, prefix, opts) {
  if (store === "r2") {
    const page = await env.MINT_MEDIA.list({ prefix, limit: opts.limit || 1000, cursor: opts.cursor || undefined, startAfter: opts.startAfter || undefined });
    return {
      keys: (page.objects || []).map((o) => o.key).filter((k) => k.startsWith(prefix)),
      cursor: page.truncated ? page.cursor : null,
    };
  }
  const page = await env.MINT_DATA.list({ prefix, limit: opts.limit || 1000, cursor: opts.cursor || undefined });
  return {
    keys: (page.keys || []).map((k) => k.name).filter((k) => k.startsWith(prefix)),
    cursor: page.list_complete === false ? page.cursor : null,
  };
}

/** Sao lưu một tiền tố. Trả số thao tác đã dùng và có xong tiền tố chưa. */
async function backupSome(env, state, task, budget) {
  let used = 0;
  for (;;) {
    const page = await listPage(env, task.store, task.prefix, task.store === "r2" ? { startAfter: state.after } : { cursor: state.cursor });
    used += 1;
    let keys = page.keys;
    if (task.store === "kv" && state.after) keys = keys.filter((k) => k > state.after);
    for (const key of keys) {
      if (used + 2 > budget) return { used, done: false };
      if (task.store === "r2") {
        const obj = await env.MINT_MEDIA.get(key);
        if (obj) {
          const bytes = await obj.arrayBuffer();
          const put = await env.MINT_MEDIA.put(state.backup + "r2/" + key, bytes, { httpMetadata: obj.httpMetadata });
          if (put === null) throw new Error("backup_put_failed");
          state.counts.backupR2 += 1;
        }
      } else {
        const value = await env.MINT_DATA.get(key);
        if (value != null) {
          const put = await env.MINT_MEDIA.put(state.backup + "kv/" + key, String(value), { httpMetadata: { contentType: "text/plain; charset=utf-8" } });
          if (put === null) throw new Error("backup_put_failed");
          state.counts.backupKv += 1;
        }
      }
      used += 2;
      state.after = key;
    }
    if (task.store === "kv") {
      if (!page.cursor) return { used, done: true };
      state.cursor = page.cursor;
      state.after = "";
    } else if (!page.cursor) {
      return { used, done: true };
    }
    if (used >= budget) return { used, done: false };
  }
}

async function counterValues(env, sections) {
  const out = {};
  for (const id of sections) {
    for (const kind of RESET_SECTIONS[id].counters) {
      const obj = await env.MINT_MEDIA.get(counterKey(kind));
      out[kind] = obj ? await obj.text() : null;
    }
  }
  return out;
}

/** Xóa một tiền tố: luôn đọc trang đầu (khoá đã xóa không còn), R2 xóa theo lô một lệnh. */
async function deleteSome(env, state, task, budget) {
  let used = 0;
  for (;;) {
    const page = await listPage(env, task.store, task.prefix, { limit: task.store === "r2" ? 500 : budget });
    used += 1;
    const keys = page.keys.filter((k) => !k.startsWith(BACKUP_PREFIX));
    if (!keys.length) return { used, done: true };
    if (task.store === "r2") {
      await env.MINT_MEDIA.delete(keys);
      used += 1;
    } else {
      for (const key of keys) {
        if (used + 1 > budget) return { used, done: false };
        await env.MINT_DATA.delete(key);
        used += 1;
        state.counts.deleted[task.section] = (state.counts.deleted[task.section] || 0) + 1;
      }
      if (used >= budget) return { used, done: false };
      continue;
    }
    state.counts.deleted[task.section] = (state.counts.deleted[task.section] || 0) + keys.length;
    if (used >= budget) return { used, done: false };
  }
}

async function finalize(env, state, now) {
  const at = new Date(now).toISOString();
  for (const id of state.sections) {
    for (const kind of RESET_SECTIONS[id].counters) {
      await env.MINT_MEDIA.put(counterKey(kind), JSON.stringify({ next: 1, updatedAt: at }), { httpMetadata: { contentType: JSON_TYPE } });
    }
    if (id === "essays") {
      const empty = JSON.stringify({ nextId: 1, ids: [] });
      await env.MINT_MEDIA.put("essays/_index.json", empty, { httpMetadata: { contentType: JSON_TYPE } });
      await env.MINT_DATA.put("essays/index", empty);
    }
    await env.MINT_DATA.delete("publish/progress/" + id);
  }
  const last = { at, login: state.login, sections: state.sections, backup: state.backup, counts: state.counts };
  await env.MINT_DATA.put(RESET_LAST_KEY, JSON.stringify(last));
  await env.MINT_DATA.delete(RESET_STATE_KEY);
  return last;
}

/** Làm tiếp một phần. Trả { done:false, step, steps } hoặc { done:true, last } hoặc { error }. */
export async function stepReset(env, opts = {}) {
  const state = await readState(env);
  if (!state) return { error: "no_reset" };
  const now = opts.now != null ? Number(opts.now) : Date.now();
  const budget = Math.max(4, Number(opts.budget) || BUDGET);
  let used = 0;
  while (state.t < state.tasks.length) {
    const task = state.tasks[state.t];
    if (task.kind === "backup") {
      let res;
      try {
        res = await backupSome(env, state, task, budget - used);
      } catch (error) {
        await env.MINT_DATA.delete(RESET_STATE_KEY);
        return { error: "backup_failed", detail: String((error && error.message) || error), backup: state.backup };
      }
      used += res.used;
      if (!res.done) break;
    } else if (task.kind === "manifest") {
      try {
        const manifest = {
          createdAt: new Date(now).toISOString(),
          login: state.login,
          sections: state.sections,
          counts: { r2: state.counts.backupR2, kv: state.counts.backupKv },
          counters: await counterValues(env, state.sections),
          complete: true,
        };
        const put = await env.MINT_MEDIA.put(state.backup + "manifest.json", JSON.stringify(manifest, null, 2), { httpMetadata: { contentType: JSON_TYPE } });
        if (put === null) throw new Error("backup_put_failed");
      } catch (error) {
        await env.MINT_DATA.delete(RESET_STATE_KEY);
        return { error: "backup_failed", detail: String((error && error.message) || error), backup: state.backup };
      }
      used += 2;
    } else if (task.kind === "delete") {
      const res = await deleteSome(env, state, task, budget - used);
      used += res.used;
      if (!res.done) break;
    } else if (task.kind === "finalize") {
      const last = await finalize(env, state, now);
      return { done: true, last };
    }
    state.t += 1;
    state.cursor = null;
    state.after = "";
    if (used >= budget) break;
  }
  await env.MINT_DATA.put(RESET_STATE_KEY, JSON.stringify(state));
  const next = state.tasks[state.t];
  const phase = next && (next.kind === "backup" || next.kind === "manifest") ? "backup" : "delete";
  return { done: false, phase, step: state.t, steps: state.tasks.length, sections: state.sections, backup: state.backup };
}
