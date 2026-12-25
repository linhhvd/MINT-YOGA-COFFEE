/**
 * Mint Bot — proxy Gemini (key chỉ trên Worker secrets).
 * GET /bot?q=&h=&now=  → { answer }
 * Knowledge: KV bản Khách (`schedule/csv`, `bot/prompt`, `news/json`) + tiêu đề bài hiện.
 * Nội dung một bài chỉ đọc khi model trả READ_ESSAY:<id>. Không đọc nháp `draft/`.
 */

import { KV, EssayR2 } from "./keys.js";
import { filterIndexText, readHidden } from "./essay-hidden.mjs";
import { normalizeEssayId } from "./essay-cleanup.mjs";
import { chatRequestSource, historyForSession, persistChatTurn } from "./chat-turn.mjs";
import { normalizeSessionId } from "./chat-store.mjs";

/** Đầu vào tối đa 100.000 token. Context mô hình là 1.048.576. */
export const INPUT_TOKEN_CAP = 100_000;
export const DEFAULT_GEMINI_MODEL = "gemini-3.1-flash-lite";
/** KV `bot/model2` chưa từng lưu thì dùng model này. Ô để trống = không có model 2. */
export const DEFAULT_GEMINI_MODEL_2 = "gemini-3.5-flash-lite";
const FALLBACK =
  "Em chưa có thông tin này. Anh/chị vui lòng nhắn Zalo, Messenger, hoặc gọi trực tiếp Ms.Thủy Tiên theo số 098 123 8486 để được tư vấn thêm.";
const OUTAGE =
  "Dạ tạm thời em bị sập nguồn nên không thể trả lời anh/chị được ạ. Anh/chị vui lòng nhắn Zalo, Messenger, hoặc gọi trực tiếp cô Thủy Tiên theo số 098 123 8486 để được hướng dẫn.";

async function kvText(env, key) {
  if (!env.MINT_DATA) return null;
  try {
    const value = await env.MINT_DATA.get(key);
    if (value == null) return null;
    const text = String(value).trim();
    return text || null;
  } catch (error) {
    return null;
  }
}

function readClientNow(raw) {
  const text = String(raw || "").trim();
  if (!text) return null;
  const parsed = new Date(text);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed;
}

function formatVietnamNow(date) {
  const when = date || new Date();
  try {
    const weekday = new Intl.DateTimeFormat("vi-VN", {
      timeZone: "Asia/Ho_Chi_Minh",
      weekday: "long",
    }).format(when);
    const datePart = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Ho_Chi_Minh",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    }).format(when);
    const timePart = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Ho_Chi_Minh",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(when);
    return `${weekday}, ${datePart}, ${timePart} (giờ Việt Nam)`;
  } catch (error) {
    return when.toISOString();
  }
}

function readHistory(raw) {
  try {
    const data = JSON.parse(raw || "[]");
    if (!Array.isArray(data)) return [];
    return data
      .slice(-8)
      .map((item) => ({
        role: item && item.role === "user" ? "user" : "bot",
        text: String((item && item.text) || "").trim().slice(0, 500),
      }))
      .filter((item) => item.text);
  } catch (error) {
    return [];
  }
}

function geminiKeysInOrder(env) {
  const named = [env.GEMINI_API_KEY_MINTYOGACOFFEE, env.GEMINI_API_KEY_LSTHUYTIEN]
    .map((value) => String(value || "").trim())
    .filter(Boolean);
  const keys = named.length
    ? named
    : [env.GEMINI_API_KEY_1, env.GEMINI_API_KEY_2]
        .map((value) => String(value || "").trim())
        .filter(Boolean);
  if (keys.length < 2) return keys;
  /* Key nào đi trước đổi theo giờ. Chạm 429 / TPM / RPM thì thử key còn lại. */
  const start = Math.floor(Date.now() / 3_600_000) % keys.length;
  return [keys[start], keys[(start + 1) % keys.length]];
}

/** 2 ký tự ≈ 1 token — ước lượng chặt cho tiếng Việt, để không vượt 100.000 token. */
export function estimateTokens(text) {
  return Math.ceil(String(text || "").length / 2);
}

/** Rỗng hoặc hợp lệ → tên mô hình. Sai định dạng → chuỗi rỗng. */
export function normalizeGeminiModel(raw) {
  const text = String(raw || "").trim();
  if (!text) return DEFAULT_GEMINI_MODEL;
  if (!/^gemini-[a-z0-9][a-z0-9._-]{0,79}$/i.test(text)) return "";
  return text;
}

/** Ô model 2: rỗng giữ rỗng. Sai định dạng → chuỗi rỗng. */
export function optionalGeminiModel(raw) {
  const text = String(raw || "").trim();
  if (!text) return "";
  if (!/^gemini-[a-z0-9][a-z0-9._-]{0,79}$/i.test(text)) return "";
  return text;
}

/** `key` = xoay key. `model` = đổi mô hình. `ok` = HTTP thành công. */
export function geminiCallKind(status, body) {
  const text = String(body || "");
  if (
    status === 429 ||
    status === 401 ||
    status === 403 ||
    /RESOURCE_EXHAUSTED|rate limit|tokens per minute|\bTPM\b|requests per minute|\bRPM\b/i.test(text)
  ) {
    return "key";
  }
  if (status >= 200 && status < 300) return "ok";
  return "model";
}

/** Chỉ dẫn kỹ thuật tối thiểu — không đụng KV `bot/prompt`. */
export const BOT_KNOWLEDGE_GUIDE = [
  "CHỈ DẪN KỸ THUẬT (Worker, không phải nội dung quản lý):",
  "- Thông báo: dùng khối THÔNG BÁO đầy đủ (id, title, date, expires, body, color nếu có). Mỗi tin ghi CÒN HẠN hoặc HẾT HẠN. Không bỏ tin hết hạn. Khách hỏi tin hết hạn thì vẫn tìm thấy, nhưng phải nói tin đã hết hạn.",
  "- Khi trả lời khách về thông báo: nói bằng lời thường (tiêu đề, nội dung, còn hạn hoặc đã hết hạn). Không in nhãn (CÒN HẠN) / CÒN HẠN / HẾT HẠN / hạn: CÒN HẠN, không đọc các trường thô id, expires, color (và dạng id:, expires:, color:).",
  "- Lịch học: khi báo lịch, nói đây là lịch cố định đang áp dụng. Luôn đối chiếu nội dung các thông báo CÒN HẠN xem có tin nào tạm thời ảnh hưởng giờ học không, rồi đưa kèm câu trả lời. Đối chiếu đúng thời gian áp dụng ghi trong nội dung thông báo. Không gộp nhầm ngày nghỉ theo lịch tuần vào kỳ nghỉ lễ chưa tới. Tin hết hạn không dùng để đổi lịch đang áp dụng.",
  "- Bài viết: lượt này chỉ có tiêu đề (id + ngày nếu có). Id chỉ dùng nội bộ. Khách chỉ hỏi danh sách bài thì trả lời tên bài + ngày đăng, không đọc nội dung, không hiện mã id (001, 006…).",
  "- Khi câu hỏi nhắc tên hoặc chủ đề trùng một bài trong DANH SÁCH BÀI VIẾT ĐANG HIỆN: bắt buộc trả đúng một dòng READ_ESSAY:<id>. Không tự trả lời «không có thông tin» trước khi đọc. Không gửi dòng này cho khách.",
  "- Không bịa nội dung bài hay ảnh. Không đọc bài ngoài danh sách. Bài không có nội dung text thì nói rõ, không bịa chữ từ ảnh.",
].join("\n");

export const BOT_ESSAY_READ_GUIDE = [
  "CHỈ DẪN KỸ THUẬT (Worker):",
  "- Đã có nội dung đúng một bài trong khối NỘI DUNG BÀI ĐANG ĐỌC. Trả lời khách từ khối đó và các khối luôn giữ.",
  "- Khi nhắc bài: nêu tên bài + ngày đăng. Không hiện mã id nội bộ (001, 006…). Không trả READ_ESSAY.",
  "- Không bịa nội dung ảnh. Bài không có nội dung text thì nói rõ.",
  "- Thông báo: dùng đủ nội dung tin. Tin hết hạn vẫn tìm thấy, nhưng phải nói tin đã hết hạn.",
  "- Khi trả lời khách về thông báo: nói bằng lời thường (tiêu đề, nội dung, còn hạn hoặc đã hết hạn). Không in nhãn (CÒN HẠN) / CÒN HẠN / HẾT HẠN / hạn: CÒN HẠN, không đọc các trường thô id, expires, color (và dạng id:, expires:, color:).",
  "- Lịch học: khi báo lịch, nói đây là lịch cố định đang áp dụng. Luôn đối chiếu nội dung các thông báo CÒN HẠN xem có tin nào tạm thời ảnh hưởng giờ học không, rồi đưa kèm câu trả lời. Đối chiếu đúng thời gian áp dụng ghi trong nội dung thông báo. Không gộp nhầm ngày nghỉ theo lịch tuần vào kỳ nghỉ lễ chưa tới. Tin hết hạn không dùng để đổi lịch đang áp dụng.",
].join("\n");

export const BOT_RATE_LIMIT = 18;
export const BOT_RATE_WINDOW_MS = 60_000;
export const BOT_RATE_LIMIT_ANSWER =
  "Dạ em nhận được nhiều câu hỏi cùng lúc. Anh/chị vui lòng đợi khoảng một phút rồi nhắn lại giúp em ạ.";

const botRateHits = new Map();

/**
 * Ghép prompt. Hướng dẫn, lịch, full thông báo, tiêu đề bài, và nội dung bài đang đọc luôn giữ.
 * Chạm 100.000 token thì bỏ khoảng nửa chat cũ; còn vượt thì bỏ nửa cũ của phần còn lại.
 */
export function buildGeminiPrompt({
  instruction,
  nowLine,
  schedule,
  historyLines,
  question,
  news,
  essayTitles,
  essayBody,
  techGuide,
}) {
  const guide = String(instruction || "").trim();
  let turns = (historyLines || []).map((line) => String(line || "").trim()).filter(Boolean);
  const scheduleText = String(schedule || "").trim();
  const now = String(nowLine || "").trim();
  const ask = String(question || "").trim();
  const newsText = String(news || "").trim();
  const titlesText = String(essayTitles || "").trim();
  const bodyText = String(essayBody || "").trim();
  const tech = String(techGuide || "").trim();

  const assemble = () => {
    const lines = [guide];
    if (tech) {
      lines.push("", tech);
    }
    lines.push(
      "",
      "BÂY GIỜ (bắt buộc dùng khi hiểu hôm nay / ngày mai / thứ mấy / còn lớp nào):",
      now,
      "",
      "LỊCH HỌC MỚI NHẤT (file lịch học.csv, ưu tiên hơn bảng lịch trong mục 4 nếu khác nhau):",
      scheduleText || "(chưa tải được)",
      "",
      "THÔNG BÁO (bản khách, đầy đủ id / title / date / expires / body / color nếu có):",
      newsText || "(chưa tải được)",
      "",
      "DANH SÁCH BÀI VIẾT ĐANG HIỆN (chỉ tiêu đề, chưa có nội dung):",
      titlesText || "(chưa có bài viết)",
    );
    if (bodyText) {
      lines.push("", "NỘI DUNG BÀI ĐANG ĐỌC:", bodyText);
    }
    lines.push(
      "",
      "LỊCH SỬ PHIÊN NÀY:",
      turns.length ? turns.join("\n") : "(chưa có)",
      "",
      "CÂU HỎI MỚI:",
      ask,
    );
    return lines.join("\n");
  };

  while (turns.length && estimateTokens(assemble()) > INPUT_TOKEN_CAP) {
    const drop = Math.max(1, Math.ceil(turns.length / 2));
    turns = turns.slice(drop);
  }
  return assemble();
}

/** Ngày lịch d/m/y → YYYYMMDD. Sai → null. */
export function parseDmYValue(raw) {
  const m = String(raw || "")
    .trim()
    .match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) return null;
  const day = Number(m[1]);
  const month = Number(m[2]);
  const year = Number(m[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return null;
  }
  return year * 10000 + month * 100 + day;
}

/** Ngày lịch Việt Nam Asia/Ho_Chi_Minh → YYYYMMDD. */
export function vietnamYmd(date) {
  const when = date instanceof Date && !Number.isNaN(date.getTime()) ? date : new Date();
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Ho_Chi_Minh",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).formatToParts(when);
  const get = (type) => {
    const part = parts.find((item) => item.type === type);
    return part ? Number(part.value) : 0;
  };
  return get("year") * 10000 + get("month") * 100 + get("day");
}

/** Còn hạn nếu hôm nay (VN) ≤ hết ngày hết hạn. Thiếu / sai expires → hết hạn. */
export function isNewsActive(expires, now) {
  const exp = parseDmYValue(expires);
  if (exp == null) return false;
  return vietnamYmd(now) <= exp;
}

function newsRows(rawText) {
  if (rawText == null || !String(rawText).trim()) return [];
  let raw;
  try {
    raw = JSON.parse(String(rawText));
  } catch (error) {
    return null;
  }
  if (Array.isArray(raw)) return raw;
  if (raw && typeof raw === "object" && Array.isArray(raw.items)) return raw.items;
  return [];
}

/** Full thông báo cho prompt, kèm nhãn CÒN HẠN / HẾT HẠN. JSON hỏng → null. */
export function formatNewsForBot(rawText, now) {
  const rows = newsRows(rawText);
  if (rows == null) return null;
  const blocks = [];
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const id = String(row.id ?? "").trim();
    const title = String(row.title || "").trim();
    const date = String(row.date || row.posted || "").trim();
    const expires = String(row.expires || "").trim();
    const body = String(row.body || "")
      .replace(/^\uFEFF/, "")
      .trim();
    const color = String(row.color || "")
      .trim()
      .toUpperCase();
    if (!title && !body) continue;
    const active = isNewsActive(expires, now);
    const lines = [
      `id: ${id || "(không id)"}`,
      `title: ${title}`,
      `date: ${date}`,
      `expires: ${expires}`,
      `hạn: ${active ? "CÒN HẠN" : "HẾT HẠN"}`,
    ];
    if (color === "G" || color === "P" || color === "O") lines.push(`color: ${color}`);
    lines.push(`body: ${body}`);
    blocks.push(lines.join("\n"));
  }
  return blocks.length ? blocks.join("\n\n") : "(chưa có thông báo)";
}

export function parseReadEssaySignal(text) {
  const match = String(text || "").match(/READ_ESSAY\s*:\s*(\d+)/i);
  return match ? normalizeEssayId(match[1]) : "";
}

export function stripReadEssaySignal(text) {
  return String(text || "")
    .replace(/READ_ESSAY\s*:\s*\d+/gi, "")
    .replace(/[ \t]+\n/g, "\n")
    .trim();
}

function isEssayTextPart(name) {
  return /\.txt$/i.test(String(name || ""));
}

function isEssayVideoPart(name) {
  return /\.(mp4|mov)$/i.test(String(name || ""));
}

function isEssayImagePart(name) {
  return /\.(webp|jpe?g|png|gif)$/i.test(String(name || ""));
}

/** Ngữ cảnh một bài: các part .txt; không text → nói rõ, kèm số ảnh/video nếu biết. */
export function formatEssayBodyForBot({ id, title, date, parts, texts }) {
  const names = Array.isArray(parts) ? parts.map((name) => String(name || "")).filter(Boolean) : [];
  const textParts = names.filter(isEssayTextPart);
  const chunks = [];
  for (const name of textParts) {
    const raw = texts && Object.prototype.hasOwnProperty.call(texts, name) ? texts[name] : "";
    const body = String(raw || "")
      .replace(/^\uFEFF/, "")
      .trim();
    if (body) chunks.push(body);
  }
  const imageCount = names.filter(isEssayImagePart).length;
  const videoCount = names.filter(isEssayVideoPart).length;
  const lines = [
    `id: ${id}`,
    `title: ${String(title || "").trim()}`,
    `date: ${String(date || "").trim()}`,
  ];
  if (!chunks.length) {
    const media = [];
    if (imageCount) media.push(`${imageCount} ảnh`);
    if (videoCount) media.push(`${videoCount} video`);
    lines.push(
      media.length
        ? `Bài không có nội dung text (${media.join(", ")}). Không bịa nội dung ảnh hay video.`
        : "Bài không có nội dung text. Không bịa nội dung.",
    );
  } else {
    lines.push("text:", chunks.join("\n\n"));
  }
  return lines.join("\n");
}

export function formatEssayTitlesForBot(essays) {
  const rows = Array.isArray(essays) ? essays : [];
  if (!rows.length) return "(chưa có bài viết)";
  return rows
    .map((item) => {
      const id = String((item && item.id) || "").trim();
      const title = String((item && item.title) || "").trim();
      const date = String((item && item.date) || "").trim();
      return date ? `- ${id} | ${title} | ${date}` : `- ${id} | ${title}`;
    })
    .join("\n");
}

/** Chữ thường, bỏ dấu tiếng Việt, gom khoảng trắng. */
export function foldEssayText(raw) {
  return String(raw || "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/**
 * Khớp câu hỏi với tiêu đề bài đang hiện.
 * Nhiều tiêu đề cùng khớp → chọn tiêu đề dài hơn. Không xét bài ẩn (caller chỉ đưa bài hiện).
 */
export function matchVisibleEssayTitle(question, essays) {
  const q = foldEssayText(question);
  if (!q) return "";
  const hits = [];
  for (const item of essays || []) {
    const title = foldEssayText(item && item.title);
    if (title.length < 4) continue;
    if (q.includes(title)) hits.push({ id: normalizeEssayId(item.id), title });
  }
  if (!hits.length) return "";
  hits.sort((a, b) => b.title.length - a.title.length || b.title.localeCompare(a.title, "en"));
  return hits[0].id;
}

export function resetBotRateLimitMemory() {
  botRateHits.clear();
}

function memoryAllowBot(ip, now) {
  const key = String(ip || "unknown");
  const t = now != null ? now : Date.now();
  const windowStart = t - BOT_RATE_WINDOW_MS;
  const prev = (botRateHits.get(key) || []).filter((stamp) => stamp > windowStart);
  if (prev.length >= BOT_RATE_LIMIT) {
    botRateHits.set(key, prev);
    return false;
  }
  prev.push(t);
  botRateHits.set(key, prev);
  return true;
}

export function botClientIp(request) {
  const cf = String((request && request.headers && request.headers.get("CF-Connecting-IP")) || "").trim();
  if (cf) return cf;
  const forwarded = String((request && request.headers && request.headers.get("X-Forwarded-For")) || "")
    .split(",")[0]
    .trim();
  return forwarded || "unknown";
}

/** true = còn hạn mức. Ưu tiên binding Cloudflare; không có thì đếm trong isolate. */
export async function allowBotRequest(request, env, now) {
  const ip = botClientIp(request);
  const limiter = env && env.BOT_RATE_LIMITER;
  if (limiter && typeof limiter.limit === "function") {
    try {
      const result = await limiter.limit({ key: ip });
      return Boolean(result && result.success);
    } catch (error) {
      /* Binding lỗi → đếm trong isolate, vẫn chặn spam. */
    }
  }
  return memoryAllowBot(ip, now);
}

function formatScheduleCsv(text) {
  return String(text || "")
    .replace(/^\uFEFF/, "")
    .split(/\r\n|\n|\r/)
    .map((line) => line.trim())
    .filter(Boolean)
    .join("\n");
}

/** Thiếu key = chưa lưu, dùng model 2 mặc định. Chuỗi rỗng = admin để trống. */
async function readSpareModel(env) {
  if (!env.MINT_DATA) return "";
  try {
    const value = await env.MINT_DATA.get(KV.botModel2);
    if (value == null) return DEFAULT_GEMINI_MODEL_2;
    return optionalGeminiModel(value);
  } catch (error) {
    return DEFAULT_GEMINI_MODEL_2;
  }
}

async function r2Text(env, key) {
  if (!env || !env.MINT_MEDIA) return null;
  try {
    const obj = await env.MINT_MEDIA.get(key);
    if (!obj) return null;
    return String(await obj.text());
  } catch (error) {
    return null;
  }
}

/** Đọc R2 rồi KV, không chép KV → R2 (GET /bot chỉ đọc). */
async function liveText(env, r2Key, kvKey) {
  const r2 = await r2Text(env, r2Key);
  if (r2 != null) return r2;
  if (!kvKey) return null;
  return kvText(env, kvKey);
}

function essayPostedSortValue(dateText) {
  return parseDmYValue(dateText) || 0;
}

/** Tiêu đề bài hiện trên bản Khách: lọc ẩn, không đọc nội dung. */
export async function loadVisibleEssayTitles(env) {
  const indexText = await liveText(env, EssayR2.index, KV.essaysIndex);
  if (indexText == null || !String(indexText).trim()) return { essays: [], ids: [] };
  const hidden = await readHidden(env);
  const visibleText = filterIndexText(indexText, hidden.ids);
  let ids = [];
  try {
    const parsed = JSON.parse(String(visibleText));
    ids = Array.isArray(parsed && parsed.ids)
      ? parsed.ids.map((id) => normalizeEssayId(id)).filter(Boolean)
      : [];
  } catch (error) {
    return { essays: [], ids: [] };
  }
  const essays = [];
  for (const id of ids) {
    const metaText = await liveText(env, EssayR2.meta(id), `essays/${id}/meta`);
    if (metaText == null) continue;
    let meta;
    try {
      meta = JSON.parse(metaText);
    } catch (error) {
      continue;
    }
    const title = String((meta && meta.title) || "").trim();
    if (!title) continue;
    essays.push({
      id,
      title,
      date: String((meta && meta.date) || "").trim(),
    });
  }
  essays.sort((a, b) => {
    const diff = essayPostedSortValue(b.date) - essayPostedSortValue(a.date);
    if (diff) return diff;
    return String(b.id).localeCompare(String(a.id), "en", { numeric: true });
  });
  return { essays, ids: essays.map((item) => item.id) };
}

/**
 * Đọc đúng một bài hiện. Id lạ / ẩn / không có meta → { missing: true }, không đọc part.
 */
export async function loadVisibleEssayBody(env, rawId, visibleIds) {
  const id = normalizeEssayId(rawId);
  const allow = new Set((visibleIds || []).map((item) => normalizeEssayId(item)).filter(Boolean));
  if (!id || !allow.has(id)) return { missing: true, id: id || String(rawId || "") };
  const hidden = await readHidden(env);
  if (hidden.ids.includes(id)) return { missing: true, id };
  const metaText = await liveText(env, EssayR2.meta(id), `essays/${id}/meta`);
  if (metaText == null) return { missing: true, id };
  let meta;
  try {
    meta = JSON.parse(metaText);
  } catch (error) {
    return { missing: true, id };
  }
  const parts = Array.isArray(meta && meta.parts) ? meta.parts.filter(Boolean) : [];
  const texts = {};
  for (const name of parts) {
    if (!isEssayTextPart(name)) continue;
    const body = await r2Text(env, EssayR2.part(id, name));
    texts[name] = body == null ? "" : body;
  }
  return {
    missing: false,
    id,
    text: formatEssayBodyForBot({
      id,
      title: String((meta && meta.title) || "").trim(),
      date: String((meta && meta.date) || "").trim(),
      parts,
      texts,
    }),
  };
}

async function loadRepoKnowledge(env, now) {
  const [prompt, scheduleRaw, newsRaw, modelRaw, model2, essays] = await Promise.all([
    kvText(env, KV.botPrompt),
    kvText(env, KV.schedule),
    kvText(env, KV.news),
    kvText(env, KV.botModel),
    readSpareModel(env),
    loadVisibleEssayTitles(env),
  ]);
  const news = formatNewsForBot(newsRaw, now);
  return {
    prompt: String(prompt || "").trim(),
    schedule: formatScheduleCsv(scheduleRaw),
    news: news == null ? "(không đọc được thông báo)" : news,
    essayTitles: formatEssayTitlesForBot(essays.essays),
    visibleEssays: essays.essays,
    visibleEssayIds: essays.ids,
    model: normalizeGeminiModel(modelRaw) || DEFAULT_GEMINI_MODEL,
    model2,
  };
}

function geminiNote(status, body) {
  try {
    const data = JSON.parse(body || "{}");
    const finish = String(
      (data && data.candidates && data.candidates[0] && data.candidates[0].finishReason) ||
        (data && data.error && data.error.status) ||
        ""
    );
    const message = String((data && data.error && data.error.message) || "").slice(0, 160);
    return { status, finish, message };
  } catch (error) {
    return { status, finish: "", message: "" };
  }
}

async function callGemini(key, model, prompt, thinking) {
  const modelId = normalizeGeminiModel(model) || DEFAULT_GEMINI_MODEL;
  const url =
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelId)}:generateContent` +
    `?key=${encodeURIComponent(key)}`;
  const generationConfig = { temperature: 0.2 };
  if (thinking) {
    generationConfig.thinkingConfig = { thinkingLevel: "MINIMAL", includeThoughts: false };
  }
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig,
      }),
      signal: AbortSignal.timeout(20000),
    });
    const body = await res.text();
    const thinkingRejected = res.status === 400 && Boolean(thinking);
    const kind = geminiCallKind(res.status, body);
    return {
      kind,
      ok: res.ok,
      thinkingRejected,
      status: res.status,
      body,
    };
  } catch (error) {
    const timedOut = error && (error.name === "TimeoutError" || error.name === "AbortError");
    return {
      kind: "model",
      ok: false,
      thinkingRejected: Boolean(thinking),
      status: timedOut ? 0 : -1,
      body: "",
    };
  }
}

function readAnswer(body) {
  const data = JSON.parse(body);
  const candidate = data && data.candidates && data.candidates[0];
  const parts = (candidate && candidate.content && candidate.content.parts) || [];
  const text = parts
    .filter((part) => part.text && !part.thought)
    .map((part) => part.text)
    .join("")
    .trim();
  const finish = String((candidate && candidate.finishReason) || "");
  return { text, finish };
}

/** Có chữ thì trả nguyên. Key lỗi thì caller xoay key. Model lỗi thì caller đổi model. 400 hoặc chữ rỗng thì gọi lại có MINIMAL. */
async function completeWithKey(key, model, prompt) {
  let result = await callGemini(key, model, prompt, false);
  let note = geminiNote(result.status, result.body);
  if (result.ok) {
    try {
      const parsed = readAnswer(result.body);
      note.finish = parsed.finish;
      if (parsed.text) return { text: parsed.text, note };
    } catch (error) {
      note.parse = "fail";
    }
  }
  if (result.kind === "key") return { text: "", kind: "key", note };
  if (result.kind === "model" && result.status !== 400) return { text: "", kind: "model", note };
  const again = await callGemini(key, model, prompt, true);
  note = geminiNote(again.status, again.body);
  if (again.ok) {
    try {
      const parsed = readAnswer(again.body);
      note.finish = parsed.finish;
      if (parsed.text) return { text: parsed.text, note };
    } catch (error) {
      note.parse = "fail";
    }
  }
  if (again.kind === "key") return { text: "", kind: "key", note };
  return { text: "", kind: "model", note };
}

async function completeAcrossModels(keys, models, prompt) {
  let note = { status: "none" };
  for (const model of models) {
    for (let i = 0; i < keys.length; i += 1) {
      const result = await completeWithKey(keys[i], model, prompt);
      note = result.note || note;
      note.model = model;
      if (result.text) return { text: result.text, note };
      if (result.kind === "key") continue;
      break;
    }
  }
  return { text: "", note };
}

function guestAnswer(text) {
  const cleaned = stripReadEssaySignal(text);
  return cleaned || FALLBACK;
}

async function askGemini(env, question, history, clientNow) {
  const keys = geminiKeysInOrder(env);
  if (!keys.length) return { text: OUTAGE, note: { status: "no_key" } };

  const when = clientNow || new Date();
  const knowledge = await loadRepoKnowledge(env, when);
  const historyLines = (history || []).map(
    (turn) => `${turn.role === "user" ? "Khách" : "Mint bot"}: ${turn.text}`
  );
  const instruction =
    knowledge.prompt ||
    `Bạn là Mint Bot của phòng tập Mint Yoga & Coffee. Chỉ trả lời dựa trên thông tin được cung cấp. Không bịa. Nếu không có thông tin, nói đúng câu: ${FALLBACK}`;
  const prompt = buildGeminiPrompt({
    instruction,
    nowLine: formatVietnamNow(clientNow),
    schedule: knowledge.schedule,
    news: knowledge.news,
    essayTitles: knowledge.essayTitles,
    techGuide: BOT_KNOWLEDGE_GUIDE,
    historyLines,
    question,
  });

  const models = [knowledge.model];
  if (knowledge.model2 && knowledge.model2 !== knowledge.model) models.push(knowledge.model2);

  const first = await completeAcrossModels(keys, models, prompt);
  if (!first.text) return { text: OUTAGE, note: first.note };

  let readId = parseReadEssaySignal(first.text);
  if (!readId) readId = matchVisibleEssayTitle(question, knowledge.visibleEssays);
  if (!readId) return { text: guestAnswer(first.text), note: first.note };

  const essay = await loadVisibleEssayBody(env, readId, knowledge.visibleEssayIds);
  const essayBody = essay.missing
    ? `Bài ${essay.id || readId} không có trên trang.`
    : essay.text;
  const secondPrompt = buildGeminiPrompt({
    instruction,
    nowLine: formatVietnamNow(clientNow),
    schedule: knowledge.schedule,
    news: knowledge.news,
    essayTitles: knowledge.essayTitles,
    essayBody,
    techGuide: BOT_ESSAY_READ_GUIDE,
    historyLines,
    question,
  });
  const second = await completeAcrossModels(keys, models, secondPrompt);
  if (!second.text) return { text: OUTAGE, note: second.note };
  return { text: guestAnswer(second.text), note: second.note };
}

/**
 * Một lượt hỏi bot. `session_id` có thì lưu R2; thiếu thì giữ GET cũ (không lưu).
 * Trả { answer, session_id? }.
 */
export async function runBotTurn(request, env, ctx, input) {
  const question = String((input && input.q) || "")
    .trim()
    .slice(0, 500);
  const sessionRaw = input && input.session_id;
  const persist = Boolean(input && input.persist);
  let sessionId = normalizeSessionId(sessionRaw);
  let answer = FALLBACK;
  if (question) {
    const allowed = await allowBotRequest(request, env);
    if (!allowed) return sessionId || persist ? { answer: BOT_RATE_LIMIT_ANSWER, session_id: sessionId } : { answer: BOT_RATE_LIMIT_ANSWER };
    try {
      const history = persist
        ? await historyForSession(env, sessionId, readHistory(input && input.h))
        : readHistory(input && input.h);
      const result = await askGemini(env, question, history, readClientNow(input && input.now));
      answer = result.text || OUTAGE;
    } catch (error) {
      answer = OUTAGE;
    }
    if (persist) {
      try {
        const source = await chatRequestSource(request, env);
        const saved = await persistChatTurn(env, ctx, {
          sessionId,
          source,
          userText: question,
          assistantText: answer,
          createIfMissing: true,
        });
        sessionId = saved.session_id || sessionId;
      } catch (error) {
        /* Lưu chat lỗi không được làm hỏng câu trả lời khách. */
      }
    }
  }
  if (persist) return { answer, session_id: sessionId || "" };
  return { answer };
}

/** Xử lý GET /bot — trả { answer }. Có session_id thì lưu phiên. `dbg=1` không còn trả note. */
export async function handleBotRequest(request, env, ctx) {
  const url = new URL(request.url);
  const sessionId = String(url.searchParams.get("session_id") || "").trim();
  return runBotTurn(request, env, ctx, {
    q: url.searchParams.get("q"),
    h: url.searchParams.get("h"),
    now: url.searchParams.get("now"),
    session_id: sessionId,
    persist: Boolean(sessionId),
  });
}
