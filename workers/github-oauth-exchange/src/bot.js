/**
 * Mint Bot — proxy Gemini (key chỉ trên Worker secrets).
 * GET /bot?q=&h=&now=  → { answer }
 * Knowledge: chỉ KV (`schedule/csv`, `bot/prompt`) — không fallback Pages/`data/`.
 */

import { KV } from "./keys.js";

/** Đầu vào tối đa 100.000 token. Context mô hình là 1.048.576. */
export const INPUT_TOKEN_CAP = 100_000;
export const DEFAULT_GEMINI_MODEL = "gemini-3.1-flash-lite";
/** Khi model đang chọn báo quá tải, thử lần lượt các model này. */
const SPARE_MODELS = ["gemini-3.5-flash-lite", "gemini-2.5-flash"];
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

/**
 * Ghép prompt. Hướng dẫn và lịch luôn giữ nguyên.
 * Chạm 100.000 token thì bỏ khoảng nửa chat cũ; còn vượt thì bỏ nửa cũ của phần còn lại.
 */
export function buildGeminiPrompt({ instruction, nowLine, schedule, historyLines, question }) {
  const guide = String(instruction || "").trim();
  let turns = (historyLines || []).map((line) => String(line || "").trim()).filter(Boolean);
  const scheduleText = String(schedule || "").trim();
  const now = String(nowLine || "").trim();
  const ask = String(question || "").trim();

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

  while (turns.length && estimateTokens(assemble()) > INPUT_TOKEN_CAP) {
    const drop = Math.max(1, Math.ceil(turns.length / 2));
    turns = turns.slice(drop);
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
    return {
      limited:
        res.status === 429 ||
        res.status === 503 ||
        /RESOURCE_EXHAUSTED|rate limit|tokens per minute|\bTPM\b|requests per minute|\bRPM\b/i.test(body),
      missing:
        res.status === 404 ||
        /NOT_FOUND|no longer available|is not found/i.test(body),
      ok: res.ok,
      thinkingRejected,
      status: res.status,
      body,
    };
  } catch (error) {
    const timedOut = error && (error.name === "TimeoutError" || error.name === "AbortError");
    return {
      limited: false,
      missing: false,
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

/** Không bật suy nghĩ trước. 400, hết giờ, hoặc chữ rỗng thì gọi lại có MINIMAL. */
async function completeWithKey(key, model, prompt) {
  let result = await callGemini(key, model, prompt, false);
  let note = geminiNote(result.status, result.body);
  if (result.ok) {
    try {
      const parsed = readAnswer(result.body);
      note.finish = parsed.finish;
      if (parsed.text) return { text: parsed.text, limited: false, note };
    } catch (error) {
      note.parse = "fail";
    }
  }
  if (result.limited || result.missing) {
    return { text: "", limited: Boolean(result.limited), missing: Boolean(result.missing), note };
  }
  const again = await callGemini(key, model, prompt, true);
  note = geminiNote(again.status, again.body);
  if (!again.ok) {
    return { text: "", limited: again.limited, missing: Boolean(again.missing), note };
  }
  try {
    const parsed = readAnswer(again.body);
    note.finish = parsed.finish;
    if (parsed.text) return { text: parsed.text, limited: false, note };
  } catch (error) {
    note.parse = "fail";
  }
  return { text: "", limited: false, note };
}

async function askGemini(env, question, history, clientNow) {
  const keys = geminiKeysInOrder(env);
  if (!keys.length) return { text: FALLBACK, note: { status: "no_key" } };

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

  const models = [knowledge.model];
  for (const extra of SPARE_MODELS) {
    if (extra !== knowledge.model) models.push(extra);
  }

  let note = { status: "none" };
  for (const model of models) {
    let overloaded = false;
    for (let i = 0; i < keys.length; i += 1) {
      const result = await completeWithKey(keys[i], model, prompt);
      note = result.note || note;
      note.model = model;
      if (result.text) return { text: result.text, note };
      if (result.missing) {
        overloaded = true;
        break;
      }
      if (!result.limited) return { text: FALLBACK, note };
      overloaded = true;
    }
    if (!overloaded) break;
  }
  return { text: FALLBACK, note };
}

/** Xử lý GET /bot — trả { answer }. */
export async function handleBotRequest(request, env) {
  const url = new URL(request.url);
  const question = String(url.searchParams.get("q") || "")
    .trim()
    .slice(0, 500);
  const debug = url.searchParams.get("dbg") === "1";
  let answer = FALLBACK;
  let note = null;
  if (question) {
    try {
      const result = await askGemini(
        env,
        question,
        readHistory(url.searchParams.get("h")),
        readClientNow(url.searchParams.get("now"))
      );
      answer = result.text || FALLBACK;
      note = result.note || null;
    } catch (error) {
      answer = FALLBACK;
      note = { thrown: String((error && error.message) || error).slice(0, 180) };
    }
  }
  if (debug) return { answer, note };
  return { answer };
}
