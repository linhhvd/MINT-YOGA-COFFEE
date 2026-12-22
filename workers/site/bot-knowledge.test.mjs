import assert from "node:assert/strict";
import test from "node:test";
import {
  BOT_KNOWLEDGE_GUIDE,
  buildGeminiPrompt,
  formatEssayBodyForBot,
  formatNewsForBot,
  handleBotRequest,
  isNewsActive,
  loadVisibleEssayBody,
  loadVisibleEssayTitles,
  parseReadEssaySignal,
} from "./bot.js";

function memoryKv() {
  const data = new Map();
  return {
    data,
    async get(k) {
      return data.has(k) ? data.get(k) : null;
    },
    async put(k, v) {
      data.set(k, String(v));
    },
    async delete(k) {
      data.delete(k);
    },
  };
}

function memoryR2() {
  const data = new Map();
  const obj = (text) => ({
    async text() {
      return String(text);
    },
  });
  return {
    data,
    async get(k) {
      return data.has(k) ? obj(data.get(k)) : null;
    },
    async put(k, v) {
      data.set(k, String(v));
    },
  };
}

function makeEnv() {
  return {
    MINT_DATA: memoryKv(),
    MINT_MEDIA: memoryR2(),
    GEMINI_API_KEY_MINTYOGACOFFEE: "k1",
    GEMINI_API_KEY_LSTHUYTIEN: "k2",
  };
}

const NOW_VN = "2026-12-22T10:00:00+07:00";

async function seedKnowledge(env) {
  await env.MINT_DATA.put("bot/prompt", "PROMPT_KV_GIU_NGUYEN");
  await env.MINT_DATA.put("schedule/csv", "Thứ hai,Nghỉ");
  await env.MINT_DATA.put(
    "news/json",
    JSON.stringify({
      nextId: 4,
      items: [
        {
          id: "3",
          title: "Tin còn hạn",
          date: "01/12/2026",
          expires: "22/12/2026",
          body: "Nội dung tin còn hạn đầy đủ.",
          color: "G",
        },
        {
          id: "2",
          title: "Tin hết hạn",
          date: "01/11/2026",
          expires: "21/12/2026",
          body: "Nội dung tin hết hạn đầy đủ.",
        },
        {
          id: "1",
          title: "Tin thiếu hạn",
          date: "01/10/2026",
          body: "Không có expires.",
        },
      ],
    }),
  );
  await env.MINT_DATA.put("draft/news/json", JSON.stringify({ items: [{ id: "9", title: "Nháp", body: "KHONG_DOC_NHAP" }] }));
  await env.MINT_MEDIA.put("essays/_index.json", JSON.stringify({ nextId: 4, ids: ["003", "002", "001"] }));
  await env.MINT_MEDIA.put("essays/_hidden.json", JSON.stringify({ ids: ["002"], updatedAt: "2026-12-01T00:00:00.000Z" }));
  await env.MINT_MEDIA.put(
    "essays/001/_meta.json",
    JSON.stringify({ title: "Bài hiện", date: "10/12/2026", parts: ["text_0000001.txt", "pic_0000001.webp"] }),
  );
  await env.MINT_MEDIA.put("essays/001/text_0000001.txt", "Nội dung bài hiện.\n");
  await env.MINT_MEDIA.put("essays/001/pic_0000001.webp", "fake-image");
  await env.MINT_MEDIA.put(
    "essays/002/_meta.json",
    JSON.stringify({ title: "Bài ẩn", date: "11/12/2026", parts: ["text_0000002.txt"] }),
  );
  await env.MINT_MEDIA.put("essays/002/text_0000002.txt", "NOI_DUNG_BAI_AN");
  await env.MINT_MEDIA.put(
    "essays/003/_meta.json",
    JSON.stringify({ title: "Bài chỉ ảnh", date: "12/12/2026", parts: ["pic_0000002.webp", "clip.mp4"] }),
  );
  await env.MINT_MEDIA.put("essays/003/pic_0000002.webp", "fake-image-2");
}

function geminiOk(text) {
  return {
    ok: true,
    status: 200,
    async text() {
      return JSON.stringify({ candidates: [{ content: { parts: [{ text }] }, finishReason: "STOP" }] });
    },
  };
}

test("tin còn hạn / hết hạn theo ngày VN; thiếu expires = hết hạn", () => {
  const noon = new Date(NOW_VN);
  assert.equal(isNewsActive("22/12/2026", noon), true);
  assert.equal(isNewsActive("21/12/2026", noon), false);
  assert.equal(isNewsActive("", noon), false);
  assert.equal(isNewsActive("không phải ngày", noon), false);
  /* 22/12 00:30 VN = 21/12 17:30 UTC — vẫn còn hạn ngày 22. */
  assert.equal(isNewsActive("22/12/2026", new Date("2026-12-21T17:30:00Z")), true);
});

test("format thông báo: full body + nhãn hạn; nhận mảng cũ", () => {
  const now = new Date(NOW_VN);
  const wrapped = formatNewsForBot(
    JSON.stringify({
      nextId: 2,
      items: [{ id: "1", title: "A", date: "1/12/2026", expires: "22/12/2026", body: "Body A", color: "P" }],
    }),
    now,
  );
  assert.match(wrapped, /id: 1/);
  assert.match(wrapped, /title: A/);
  assert.match(wrapped, /body: Body A/);
  assert.match(wrapped, /color: P/);
  assert.match(wrapped, /hạn: CÒN HẠN/);
  const legacy = formatNewsForBot(
    JSON.stringify([{ id: "8", title: "Cũ", date: "01/01/2026", expires: "02/01/2026", body: "Body cũ" }]),
    now,
  );
  assert.match(legacy, /hạn: HẾT HẠN/);
  assert.match(legacy, /body: Body cũ/);
});

test("bài không txt → ngữ cảnh không có nội dung text", () => {
  const text = formatEssayBodyForBot({
    id: "003",
    title: "Bài chỉ ảnh",
    date: "12/12/2026",
    parts: ["pic_0000002.webp", "clip.mp4"],
    texts: {},
  });
  assert.match(text, /Bài không có nội dung text/);
  assert.match(text, /1 ảnh/);
  assert.match(text, /1 video/);
  assert.doesNotMatch(text, /fake-image/);
});

test("prompt giữ thông báo + tiêu đề + nội dung bài khi cắt lịch sử", () => {
  const historyLines = Array.from({ length: 8 }, (_, i) => `Khách: ${"x".repeat(40000)} lượt ${i}`);
  const prompt = buildGeminiPrompt({
    instruction: "HD",
    nowLine: "now",
    schedule: "LICH",
    news: "TIN_FULL_BODY",
    essayTitles: "- 001 | Bài hiện | 10/12/2026",
    essayBody: "NOI_DUNG_BAI_DANG_DOC",
    techGuide: BOT_KNOWLEDGE_GUIDE,
    historyLines,
    question: "hỏi",
  });
  assert.match(prompt, /TIN_FULL_BODY/);
  assert.match(prompt, /Bài hiện/);
  assert.match(prompt, /NOI_DUNG_BAI_DANG_DOC/);
  assert.match(prompt, /LICH/);
  assert.ok(prompt.length < historyLines.join("\n").length);
});

test("bài ẩn không có tiêu đề; không đọc nội dung bài ẩn", async () => {
  const env = makeEnv();
  await seedKnowledge(env);
  const listed = await loadVisibleEssayTitles(env);
  assert.deepEqual(
    listed.essays.map((item) => item.id).sort(),
    ["001", "003"],
  );
  assert.equal(
    listed.essays.some((item) => item.title === "Bài ẩn"),
    false,
  );
  const hidden = await loadVisibleEssayBody(env, "002", listed.ids);
  assert.equal(hidden.missing, true);
  const unknown = await loadVisibleEssayBody(env, "099", listed.ids);
  assert.equal(unknown.missing, true);
  const visible = await loadVisibleEssayBody(env, "001", listed.ids);
  assert.equal(visible.missing, false);
  assert.match(visible.text, /Nội dung bài hiện/);
  assert.doesNotMatch(visible.text, /NOI_DUNG_BAI_AN/);
});

test("GET /bot: lượt đầu không body bài; READ_ESSAY đọc đúng một bài; không đụng bot/prompt", async () => {
  const env = makeEnv();
  await seedKnowledge(env);
  const prompts = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (_url, init) => {
    const payload = JSON.parse(init.body);
    const prompt = payload.contents[0].parts[0].text;
    prompts.push(prompt);
    if (prompts.length === 1) return geminiOk("READ_ESSAY:001");
    return geminiOk("Bài hiện nói về nội dung bài hiện.");
  };
  try {
    const result = await handleBotRequest(
      new Request(`https://x.dev/bot?q=${encodeURIComponent("Bài hiện viết gì?")}&now=${encodeURIComponent(NOW_VN)}`),
      env,
    );
    assert.equal(result.answer, "Bài hiện nói về nội dung bài hiện.");
    assert.equal(prompts.length, 2);
    const first = prompts[0];
    const second = prompts[1];
    assert.match(first, /PROMPT_KV_GIU_NGUYEN/);
    assert.match(first, /Nội dung tin còn hạn đầy đủ/);
    assert.match(first, /Nội dung tin hết hạn đầy đủ/);
    assert.match(first, /hạn: CÒN HẠN/);
    assert.match(first, /hạn: HẾT HẠN/);
    assert.match(first, /Không có expires/);
    assert.match(first, /Bài hiện/);
    assert.match(first, /Bài chỉ ảnh/);
    assert.doesNotMatch(first, /Bài ẩn/);
    assert.doesNotMatch(first, /NOI_DUNG_BAI_AN/);
    assert.doesNotMatch(first, /Nội dung bài hiện/);
    assert.doesNotMatch(first, /KHONG_DOC_NHAP/);
    assert.doesNotMatch(first, /NỘI DUNG BÀI ĐANG ĐỌC/);
    assert.match(second, /NỘI DUNG BÀI ĐANG ĐỌC/);
    assert.match(second, /Nội dung bài hiện/);
    assert.doesNotMatch(second, /NOI_DUNG_BAI_AN/);
    assert.equal(await env.MINT_DATA.get("bot/prompt"), "PROMPT_KV_GIU_NGUYEN");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("READ_ESSAY bài ẩn hoặc id lạ: không đọc nội dung, lượt 2 bảo không có bài", async () => {
  const env = makeEnv();
  await seedKnowledge(env);
  const prompts = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (_url, init) => {
    const payload = JSON.parse(init.body);
    prompts.push(payload.contents[0].parts[0].text);
    if (prompts.length === 1) return geminiOk("READ_ESSAY:002");
    return geminiOk("Không có bài đó.");
  };
  try {
    const hidden = await handleBotRequest(
      new Request(`https://x.dev/bot?q=${encodeURIComponent("Bài ẩn viết gì?")}&now=${encodeURIComponent(NOW_VN)}`),
      env,
    );
    assert.equal(hidden.answer, "Không có bài đó.");
    assert.equal(prompts.length, 2);
    assert.match(prompts[1], /Bài 002 không có trên trang/);
    assert.doesNotMatch(prompts[1], /NOI_DUNG_BAI_AN/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("READ_ESSAY bài chỉ ảnh: lượt 2 có «không có nội dung text»", async () => {
  const env = makeEnv();
  await seedKnowledge(env);
  const prompts = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (_url, init) => {
    const payload = JSON.parse(init.body);
    prompts.push(payload.contents[0].parts[0].text);
    if (prompts.length === 1) return geminiOk("READ_ESSAY:003");
    return geminiOk("Bài này không có nội dung chữ.");
  };
  try {
    const result = await handleBotRequest(
      new Request(`https://x.dev/bot?q=${encodeURIComponent("Bài chỉ ảnh nói gì?")}&now=${encodeURIComponent(NOW_VN)}`),
      env,
    );
    assert.equal(result.answer, "Bài này không có nội dung chữ.");
    assert.match(prompts[1], /NỘI DUNG BÀI ĐANG ĐỌC/);
    assert.match(prompts[1], /Bài không có nội dung text \(1 ảnh, 1 video\)/);
    assert.doesNotMatch(prompts[0], /NỘI DUNG BÀI ĐANG ĐỌC/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("không READ_ESSAY thì chỉ một lượt; tín hiệu không gửi khách", async () => {
  const env = makeEnv();
  await seedKnowledge(env);
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    return geminiOk("Có bài Bài hiện và Bài chỉ ảnh.");
  };
  try {
    const result = await handleBotRequest(
      new Request(`https://x.dev/bot?q=${encodeURIComponent("Có những bài nào?")}&now=${encodeURIComponent(NOW_VN)}`),
      env,
    );
    assert.equal(calls, 1);
    assert.equal(result.answer, "Có bài Bài hiện và Bài chỉ ảnh.");
    assert.equal(parseReadEssaySignal("READ_ESSAY:001"), "001");
  } finally {
    globalThis.fetch = originalFetch;
  }
});
