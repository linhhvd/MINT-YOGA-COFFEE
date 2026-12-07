/**
 * Mint Bot — proxy Gemini (key chỉ trên Worker secrets).
 * GET /bot?q=&h=&now=  → { answer }
 * Knowledge: chỉ KV (`schedule/csv`, `bot/prompt`) — không fallback Pages/`data/`.
 */

import { KV } from "./keys.js";

/** Context của gemini-3.1-flash-lite. Đầu vào chỉ dùng một nửa. */
export const CONTEXT_TOKEN_LIMIT = 1_048_576;
export const INPUT_TOKEN_CAP = Math.floor(CONTEXT_TOKEN_LIMIT * 0.5);
export const DEFAULT_GEMINI_MODEL = "gemini-3.1-flash-lite";
const FALLBACK =
  "Em chưa có thông tin này. Anh/chị vui lòng nhắn Zalo, Messenger, hoặc gọi trực tiếp Ms.Thủy Tiên theo số 098 123 8486 để được tư vấn thêm.";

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
  const keys = [env.GEMINI_API_KEY_1, env.GEMINI_API_KEY_2]
    .map((value) => String(value || "").trim())
    .filter(Boolean);
  if (keys.length < 2) return keys;
  /* Key nào đi trước đổi theo giờ. Chạm 429 / TPM / RPM thì thử key còn lại. */
  const start = Math.floor(Date.now() / 3_600_000) % keys.length;
  return [keys[start], keys[(start + 1) % keys.length]];
}

/** 2 ký tự ≈ 1 token — ước lượng chặt cho tiếng Việt, để không vượt nửa context. */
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

/**
 * Ghép prompt. Vượt nửa context thì bỏ phần cũ: lượt chat cũ trước,
 * rồi đầu bản hướng dẫn, rồi đầu lịch.
 */
export function buildGeminiPrompt({ instruction, nowLine, schedule, historyLines, question }) {
  let guide = String(instruction || "").trim();
  let turns = (historyLines || []).map((line) => String(line || "").trim()).filter(Boolean);
  let scheduleText = String(schedule || "").trim();
  const now = String(nowLine || "").trim();
  let ask = String(question || "").trim();

  const assemble = () =>
    [
      guide,
      "",
      "BÂY GIỜ (bắt buộc dùng khi hiểu hôm nay / ngày mai / thứ mấy / còn lớp nào):",
      now,
      "",
      "LỊCH HỌC MỚI NHẤT (file lịch học.csv, ưu tiên hơn bảng lịch trong mục 4 nếu khác nhau):",
      scheduleText || "(chưa tải được)",
      "",
      "LỊCH SỬ PHIÊN NÀY:",
      turns.length ? turns.join("\n") : "(chưa có)",
      "",
      "CÂU HỎI MỚI:",
      ask,
    ].join("\n");

  const over = () => estimateTokens(assemble()) > INPUT_TOKEN_CAP;
  while (turns.length && over()) turns.shift();
  while (guide && over()) {
    const cut = Math.max(1, Math.ceil(guide.length * 0.1));
    guide = guide.slice(cut).trimStart();
  }
  while (scheduleText && over()) {
    const cut = Math.max(1, Math.ceil(scheduleText.length * 0.1));
    scheduleText = scheduleText.slice(cut).replace(/^\n+/, "");
  }
  while (ask.length > 1 && over()) {
    ask = ask.slice(Math.max(1, Math.ceil(ask.length * 0.1)));
  }
  return assemble();
}

function formatScheduleCsv(text) {
  return String(text || "")
    .replace(/^\uFEFF/, "")
    .split(/\r\n|\n|\r/)
    .map((line) => line.trim())
    .filter(Boolean)
    .join("\n");
}

async function loadRepoKnowledge(env) {
  const [prompt, scheduleRaw, modelRaw] = await Promise.all([
    kvText(env, KV.botPrompt),
    kvText(env, KV.schedule),
    kvText(env, KV.botModel),
  ]);
  return {
    prompt: String(prompt || "").trim(),
    schedule: formatScheduleCsv(scheduleRaw),
    model: normalizeGeminiModel(modelRaw) || DEFAULT_GEMINI_MODEL,
  };
}

async function callGemini(key, model, prompt, thinking) {
  const modelId = normalizeGeminiModel(model) || DEFAULT_GEMINI_MODEL;
  const url =
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelId)}:generateContent` +
    `?key=${encodeURIComponent(key)}`;
  const generationConfig = { temperature: 0.2 };
  if (thinking) generationConfig.thinkingConfig = { thinkingLevel: "MINIMAL" };
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig,
    }),
  });
  const body = await res.text();
  const thinkingRejected =
    res.status === 400 && /thinkingLevel|thinking_level|ThinkingConfig/i.test(body);
  return {
    limited:
      res.status === 429 ||
      res.status === 503 ||
      /RESOURCE_EXHAUSTED|rate limit|tokens per minute|\bTPM\b|requests per minute|\bRPM\b/i.test(body),
    ok: res.ok,
    thinkingRejected,
    body,
  };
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

/** Một key. API từ chối thinkingLevel thì gọi lại không gắn mức suy nghĩ. */
async function completeWithKey(key, model, prompt) {
  let result = await callGemini(key, model, prompt, true);
  if (result.thinkingRejected) result = await callGemini(key, model, prompt, false);
  if (!result.ok) return { text: "", limited: result.limited };
  try {
    const parsed = readAnswer(result.body);
    if (parsed.text) return { text: parsed.text, limited: false };
  } catch (error) {
    return { text: "", limited: false };
  }
  return { text: "", limited: false };
}

async function askGemini(env, question, history, clientNow) {
  const keys = geminiKeysInOrder(env);
  if (!keys.length) return FALLBACK;

  const knowledge = await loadRepoKnowledge(env);
  const historyLines = (history || []).map(
    (turn) => `${turn.role === "user" ? "Khách" : "Mint bot"}: ${turn.text}`
  );
  const prompt = buildGeminiPrompt({
    instruction:
      knowledge.prompt ||
      `Bạn là Mint Bot của phòng tập Mint Yoga & Coffee. Chỉ trả lời dựa trên thông tin được cung cấp. Không bịa. Nếu không có thông tin, nói đúng câu: ${FALLBACK}`,
    nowLine: formatVietnamNow(clientNow),
    schedule: knowledge.schedule,
    historyLines,
    question,
  });

  for (let i = 0; i < keys.length; i += 1) {
    const result = await completeWithKey(keys[i], knowledge.model, prompt);
    if (result.text) return result.text;
    if (!result.limited) break;
  }
  return FALLBACK;
}

/** Xử lý GET /bot — trả { answer }. */
export async function handleBotRequest(request, env) {
  const url = new URL(request.url);
  const question = String(url.searchParams.get("q") || "")
    .trim()
    .slice(0, 500);
  let answer = FALLBACK;
  if (question) {
    try {
      answer = await askGemini(
        env,
        question,
        readHistory(url.searchParams.get("h")),
        readClientNow(url.searchParams.get("now"))
      );
    } catch (error) {
      answer = FALLBACK;
    }
  }
  return { answer };
}
