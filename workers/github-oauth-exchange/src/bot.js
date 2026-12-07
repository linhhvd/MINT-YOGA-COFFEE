/**
 * Mint Bot — proxy Gemini (key chỉ trên Worker secrets).
 * GET /bot?q=&h=&now=  → { answer }
 * Knowledge: chỉ KV (`schedule/csv`, `bot/prompt`) — không fallback Pages/`data/`.
 */

import { KV } from "./keys.js";

const MODEL = "gemini-3.1-flash-lite";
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
  /* Xoay theo giờ — không cần KV; gặp 429 vẫn thử khóa kia. */
  const start = Math.floor(Date.now() / 3_600_000) % keys.length;
  return [keys[start], keys[(start + 1) % keys.length]];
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
  const [prompt, scheduleRaw] = await Promise.all([
    kvText(env, KV.botPrompt),
    kvText(env, KV.schedule),
  ]);
  return {
    prompt: String(prompt || "").trim(),
    schedule: formatScheduleCsv(scheduleRaw),
  };
}

async function callGemini(key, prompt, maxOutputTokens, thinking) {
  const url =
    `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent` +
    `?key=${encodeURIComponent(key)}`;
  const generationConfig = {
    temperature: 0.2,
    /* Trần này tính cả token suy nghĩ. 400 làm Gemini 3 cắt giữa lúc nghĩ,
       phần trả lời rỗng, Worker thay bằng câu «chưa có thông tin». */
    maxOutputTokens,
  };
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
      /RESOURCE_EXHAUSTED|rate limit/i.test(body),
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

/** Một key: gọi Gemini, bỏ thinkingLevel nếu API từ chối, gọi lại nếu bị cắt giữa lúc nghĩ. */
async function completeWithKey(key, prompt) {
  let useThinking = true;
  let result = await callGemini(key, prompt, 2048, true);
  if (result.thinkingRejected) {
    useThinking = false;
    result = await callGemini(key, prompt, 2048, false);
  }
  if (!result.ok) return { text: "", limited: result.limited };
  let parsed;
  try {
    parsed = readAnswer(result.body);
  } catch (error) {
    return { text: "", limited: false };
  }
  if (!parsed.text && parsed.finish === "MAX_TOKENS") {
    const again = await callGemini(key, prompt, 8192, useThinking);
    if (again.ok) {
      try {
        const second = readAnswer(again.body);
        if (second.text) return { text: second.text, limited: false };
      } catch (error) {
        /* giữ kết quả rỗng */
      }
    }
  }
  return { text: parsed.text, limited: false };
}

async function askGemini(env, question, history, clientNow) {
  const keys = geminiKeysInOrder(env);
  if (!keys.length) return FALLBACK;

  const knowledge = await loadRepoKnowledge(env);
  const historyText = (history || [])
    .map((turn) => `${turn.role === "user" ? "Khách" : "Mint bot"}: ${turn.text}`)
    .join("\n");
  const prompt = [
    knowledge.prompt ||
      `Bạn là Mint Bot của phòng tập Mint Yoga & Coffee. Chỉ trả lời dựa trên thông tin được cung cấp. Không bịa. Nếu không có thông tin, nói đúng câu: ${FALLBACK}`,
    "",
    "BÂY GIỜ (bắt buộc dùng khi hiểu hôm nay / ngày mai / thứ mấy / còn lớp nào):",
    formatVietnamNow(clientNow),
    "",
    "LỊCH HỌC MỚI NHẤT (file lịch học.csv, ưu tiên hơn bảng lịch trong mục 4 nếu khác nhau):",
    knowledge.schedule || "(chưa tải được)",
    "",
    "LỊCH SỬ PHIÊN NÀY:",
    historyText || "(chưa có)",
    "",
    "CÂU HỎI MỚI:",
    question,
  ].join("\n");

  for (let i = 0; i < keys.length; i += 1) {
    const result = await completeWithKey(keys[i], prompt);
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
