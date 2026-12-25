/** Cloudflare Worker `/bot` — Gemini key chỉ trên Worker trang. */
const botHost =
  (window.MINT_ADMIN_CONFIG && window.MINT_ADMIN_CONFIG.pagesBase) ||
  "https://mint-yoga-coffee.linh-hvd.workers.dev";
const BOT_URL =
  typeof location !== "undefined" && location.origin === botHost
    ? `${location.origin}/bot`
    : `${botHost}/bot`;
const BOT_FALLBACK =
  "Em chưa có thông tin này. Anh/chị vui lòng nhắn Zalo, Messenger, hoặc gọi trực tiếp Ms.Thủy Tiên theo số 098 123 8486 để được tư vấn thêm.";
const BOT_GREETING =
  "Em chào anh/chị. Em là bot của Mint. Em giúp được gì cho anh/chị ạ.";
const CHAT_SESSION_STORAGE_KEY = "mint.chat.session_id";

const MINT_BOT_SPRITE_VER = "20261223-namaste";
const MINT_BOT_POSE_IDLE = "namaste";
const MINT_BOT_POSE_TYPING = "typing";
const mintBotPosterCache = new Map();
let mintBotSpriteEl = null;
let mintBotSpriteExt = "gif";
let mintBotPose = MINT_BOT_POSE_IDLE;
let mintBotSpriteReady = null;

function mintBotPrefersReducedMotion() {
  return Boolean(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
}

function mintBotAssetPath(pose, ext) {
  return `img/mint_${pose}_transparent.${ext}?v=${MINT_BOT_SPRITE_VER}`;
}

/** WebP động: ImageDecoder (canvas/img không phản ánh khung động trên nhiều trình duyệt). */
async function probeMintBotAnimatedWebp() {
  if (mintBotPrefersReducedMotion()) return false;
  if (typeof ImageDecoder === "undefined") return false;
  try {
    if (!(await ImageDecoder.isTypeSupported("image/webp"))) return false;
    const response = await fetch(mintBotAssetPath(MINT_BOT_POSE_IDLE, "webp"));
    if (!response.ok) return false;
    const decoder = new ImageDecoder({
      data: await response.arrayBuffer(),
      type: "image/webp"
    });
    await decoder.completed;
    if (decoder.tracks && decoder.tracks.ready) await decoder.tracks.ready;
    const track = decoder.tracks && decoder.tracks.selectedTrack;
    if (!track) return false;
    const frameCount = Number(track.frameCount) || 0;
    const animated = Boolean(track.animated) || frameCount > 1;
    if (!animated) return false;
    const probeIndex = frameCount > 1 ? 1 : 0;
    const frame = await decoder.decode({ frameIndex: probeIndex });
    const ok = Boolean(frame && frame.image);
    if (frame?.image && typeof frame.image.close === "function") frame.image.close();
    if (typeof decoder.close === "function") decoder.close();
    return ok;
  } catch (error) {
    return false;
  }
}

function mintBotFirstFramePoster(assetUrl) {
  if (mintBotPosterCache.has(assetUrl)) return Promise.resolve(mintBotPosterCache.get(assetUrl));
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        canvas.getContext("2d").drawImage(img, 0, 0);
        const dataUrl = canvas.toDataURL("image/png");
        mintBotPosterCache.set(assetUrl, dataUrl);
        resolve(dataUrl);
      } catch (error) {
        reject(error);
      }
    };
    img.onerror = () => reject(new Error("mint-bot-sprite"));
    img.src = assetUrl;
  });
}

async function mintBotSpriteSrc(pose) {
  const ext = mintBotSpriteExt;
  const asset = mintBotAssetPath(pose, ext);
  if (mintBotPrefersReducedMotion()) return mintBotFirstFramePoster(asset);
  return asset;
}

async function applyMintBotPose(pose) {
  mintBotPose = pose;
  if (!mintBotSpriteEl) return;
  const src = await mintBotSpriteSrc(pose);
  if (mintBotPose !== pose) return;
  mintBotSpriteEl.src = src;
}

function setMintBotPose(pose) {
  mintBotPose = pose;
  if (!mintBotSpriteEl) return;
  if (mintBotPrefersReducedMotion()) {
    void applyMintBotPose(pose);
    return;
  }
  mintBotSpriteEl.src = mintBotAssetPath(pose, mintBotSpriteExt);
}

function initMintBotSprite() {
  mintBotSpriteEl = document.querySelector(".contact__bot-sprite");
  if (!mintBotSpriteEl) return Promise.resolve();
  /* GIF ngay để có hình trước khi probe WebP (~2,7 MB) xong; không chặn gửi chat. */
  mintBotSpriteEl.src = mintBotAssetPath(MINT_BOT_POSE_IDLE, mintBotSpriteExt);
  mintBotSpriteReady = probeMintBotAnimatedWebp().then((animated) => {
    mintBotSpriteExt = animated ? "webp" : "gif";
    setMintBotPose(mintBotPose);
  });
  if (window.matchMedia) {
    const motionMq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onMotion = () => {
      mintBotPosterCache.clear();
      setMintBotPose(mintBotPose);
    };
    if (typeof motionMq.addEventListener === "function") motionMq.addEventListener("change", onMotion);
    else if (typeof motionMq.addListener === "function") motionMq.addListener(onMotion);
  }
  return mintBotSpriteReady;
}

const botLog = document.querySelector("#mint-bot-log");
const botForm = document.querySelector("#mint-bot-form");
const botInput = document.querySelector("#mint-bot-input");

let scheduleRows = [];
const session = [];

function foldText(value) {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d");
}

/** Luôn đưa đáy ô chat vào tầm nhìn (câu hỏi / … đang suy nghĩ / trả lời). */
function scrollBotLogToEnd() {
  if (!botLog) return;
  botLog.scrollTop = botLog.scrollHeight;
}

/* Đáy visual dùng cho chat = visualViewport.height (user chốt 13/12 15:07, mọi hệ điều hành).
   Bỏ vv.offsetTop: iPhone focus lần hai báo offsetTop ≈ 294 nhưng vẽ fixed như offset 0. */
const visualBottomPx = () => {
  const layout = Math.max(window.innerHeight || 0, document.documentElement.clientHeight || 0);
  const vv = window.visualViewport;
  if (!vv || !(vv.height > 0)) return layout;
  return vv.height;
};

function pinFixedTop(el, clientTop) {
  el.style.bottom = "auto";
  el.style.top = "0px";
  const seated = el.getBoundingClientRect().top;
  let shift = Math.round(clientTop - seated);
  el.style.top = `${shift}px`;
  const drift = Math.round(el.getBoundingClientRect().top - clientTop);
  if (drift !== 0) el.style.top = `${shift - drift}px`;
}

function pinFixedBottom(el, clientBottom) {
  el.style.top = "auto";
  el.style.bottom = "0px";
  const seated = el.getBoundingClientRect().bottom;
  let lift = Math.round(seated - clientBottom);
  el.style.bottom = `${lift}px`;
  const drift = Math.round(el.getBoundingClientRect().bottom - clientBottom);
  if (drift !== 0) el.style.bottom = `${lift + drift}px`;
}

/** Ô nhập cao theo số dòng, tối thiểu một dòng. Cao thêm thì lịch sử thấp lại. */
function sizeBotInput() {
  if (!botInput) return;
  const head = document.querySelector("#chat-head");
  botInput.style.height = "auto";
  const oneLine = botInput.scrollHeight;
  let room = oneLine;
  if (head && botForm && !botForm.hidden) {
    const chrome = Math.max(0, botForm.getBoundingClientRect().height - botInput.getBoundingClientRect().height);
    room = Math.max(oneLine, visualBottomPx() - head.getBoundingClientRect().bottom - chrome);
  }
  const next = Math.min(botInput.scrollHeight, room);
  botInput.style.height = `${next}px`;
  botInput.style.overflowY = botInput.scrollHeight > next + 1 ? "auto" : "hidden";
}

function fitBotInput() {
  sizeBotInput();
  if (typeof window.placeMintChat === "function") window.placeMintChat();
}

function addMessage(text, role) {
  if (!botLog) return;
  const item = document.createElement("div");
  item.className = `mint-bot__msg mint-bot__msg--${role}`;
  if (typeof window.appendMarkdownBody === "function") {
    window.appendMarkdownBody(item, text);
  } else {
    String(text || "")
      .split(/(https?:\/\/\S+)/)
      .forEach((part) => {
        if (/^https?:\/\//.test(part)) {
          const link = document.createElement("a");
          link.href = part;
          link.textContent = part;
          link.target = "_blank";
          link.rel = "noopener";
          item.append(link);
        } else if (part) {
          item.append(document.createTextNode(part));
        }
      });
  }
  botLog.append(item);
  const firstOnly = botLog.children.length === 1 && botLog.scrollHeight > botLog.clientHeight;
  if (firstOnly) botLog.scrollTop = 0;
  else scrollBotLogToEnd();
}

async function loadScheduleRows() {
  try {
    if (!window.MintDataApi) return [];
    const csv = await window.MintDataApi.schedule();
    if (csv == null || !String(csv).trim()) return [];
    const rows = parseCsv(csv);
    return rows.length > 1 ? rows : [];
  } catch (error) {
    return [];
  }
}

function isScheduleQuestion(folded) {
  if (/\b(le|tet|thong bao|su kien|bai viet|yin|hoi tho)\b/.test(folded)) return false;
  return /\b(lich|gio hoc|may gio|sang|toi|chieu|thu hai|thu ba|thu tu|thu nam|thu sau|thu bay|chu nhat|cuoi tuan)\b/.test(folded);
}

function formatSchedule(rows) {
  if (!rows.length) return BOT_FALLBACK;
  const headers = rows[0].slice(1).map((cell) => cell.trim());
  const lines = [`Bây giờ: ${vietnamNowLabel()}`, "Lịch đang niêm yết:"];
  rows.slice(1).forEach((line) => {
    const label = (line[0] || "").trim();
    const cells = headers.map((_, index) => (line[index + 1] || "").trim());
    if (!label) return;
    if (!isScheduleClassRow(label)) {
      lines.push(...scheduleNoteLines(label, cells));
      return;
    }
    const bits = headers
      .map((header, index) => (header ? `${header} ${showCell(cells[index] || "")}` : ""))
      .filter(Boolean);
    lines.push(`${label}: ${bits.join(", ")}`);
  });
  return lines.join("\n");
}

function answerFromKnowledge(question) {
  const folded = foldText(question);
  if (isScheduleQuestion(folded) && scheduleRows.length) return formatSchedule(scheduleRows);
  return BOT_FALLBACK;
}

/** Chuỗi giờ Việt Nam để bot biết “hôm nay / thứ mấy”. */
function vietnamNowIso() {
  return new Date().toISOString();
}

function vietnamNowLabel(date = new Date()) {
  try {
    return new Intl.DateTimeFormat("vi-VN", {
      timeZone: "Asia/Ho_Chi_Minh",
      weekday: "long",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    }).format(date);
  } catch (error) {
    return date.toISOString();
  }
}

function chatApiBase() {
  const cfg = window.MINT_ADMIN_CONFIG || {};
  const raw =
    cfg.dataApiBase ||
    (cfg.workerBase ? String(cfg.workerBase).replace(/\/$/, "") + "/api" : "") ||
    botHost + "/api";
  return String(raw).replace(/\/$/, "");
}

function getStoredChatSessionId() {
  try {
    return sessionStorage.getItem(CHAT_SESSION_STORAGE_KEY) || "";
  } catch (error) {
    return "";
  }
}

function setStoredChatSessionId(id) {
  try {
    const text = String(id || "").trim();
    if (text) sessionStorage.setItem(CHAT_SESSION_STORAGE_KEY, text);
    else sessionStorage.removeItem(CHAT_SESSION_STORAGE_KEY);
  } catch (error) {
    /* ignore */
  }
}

function adminChatAuthHeaders() {
  const cfg = window.MINT_ADMIN_CONFIG || {};
  try {
    const raw = sessionStorage.getItem(cfg.storageKey || "mint.admin.github");
    if (!raw) return {};
    const data = JSON.parse(raw);
    if (!data || !data.accessToken) return {};
    return { Authorization: "Bearer " + data.accessToken };
  } catch (error) {
    return {};
  }
}

function isAdminChatLocked() {
  return Boolean(adminChatAuthHeaders().Authorization);
}

const GUEST_CONTACT_LABEL = "Chat với Mint bot";
const ADMIN_CONTACT_LABEL = "Xem lịch sử chat của Mint bot";
const ADMIN_CHAT_LOCK_PLACEHOLDER =
  "Đã đăng nhập admin — nhấn nhãn «Xem lịch sử chat của Mint bot» hoặc menu Admin → Lịch sử chat.";

function applyAdminChatLock() {
  if (!botForm || !botInput) return;
  const locked = isAdminChatLocked();
  botForm.classList.toggle("is-admin-chat-locked", locked);
  botInput.disabled = locked;
  botInput.readOnly = locked;
  botInput.setAttribute("aria-disabled", locked ? "true" : "false");
  const sendBtn = botForm.querySelector(".mint-bot__send");
  if (sendBtn) sendBtn.disabled = locked;
  botInput.placeholder = locked ? ADMIN_CHAT_LOCK_PLACEHOLDER : "";
  const label = document.querySelector(".contact__label");
  if (label) label.textContent = locked ? ADMIN_CONTACT_LABEL : GUEST_CONTACT_LABEL;
}

function openAdminChatHistory() {
  const api = window.MintChatAdmin;
  if (api && typeof api.open === "function") {
    void api.open("");
    return true;
  }
  return false;
}

async function askBot(question) {
  const finish = (answer) => {
    session.push({ role: "user", text: question });
    session.push({ role: "bot", text: answer });
    return answer;
  };
  if (!chatApiBase()) {
    return finish(answerFromKnowledge(question));
  }
  try {
    let prior = session.slice(-6);
    const now = vietnamNowIso();
    let body = {
      q: question,
      h: JSON.stringify(prior),
      now,
      session_id: getStoredChatSessionId() || undefined,
    };
    let payload = JSON.stringify(body);
    while (prior.length && payload.length > 6000) {
      prior = prior.slice(1);
      body = { ...body, h: JSON.stringify(prior) };
      payload = JSON.stringify(body);
    }
    const response = await fetch(`${chatApiBase()}/chat/message`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: payload,
    });
    if (!response.ok) throw new Error(String(response.status));
    const data = await response.json();
    if (data.session_id) setStoredChatSessionId(data.session_id);
    const answer =
      (data.answer || "").trim().replace(/^Đáp:\s*/i, "") || answerFromKnowledge(question);
    return finish(answer);
  } catch (error) {
    return finish(answerFromKnowledge(question));
  }
}

function setupBotToggle() {
  const toggle = document.querySelector(".contact__bot");
  const label = document.querySelector(".contact__label");
  const mid = document.querySelector(".contact__mid");
  const reach = document.querySelector(".contact__reach");
  const band = document.querySelector(".section--contact");
  const d0Anchor = document.querySelector("#chat-d0-anchor");
  const head = document.querySelector("#chat-head");
  const panel = document.querySelector("#mint-bot");
  if (!toggle || !mid || !reach || !band || !d0Anchor || !head || !panel || !botLog) return;

  let busy = false;
  let open = false;
  let pinFrame = 0;
  let dockTimer = 0;
  /* Đang bay từ band lên header: không cho dockBot / placeChat kéo bot về đích giữa chừng. */
  let botFlyingIn = false;
  let flyInFrame = 0;
  let compactIntro = false;
  let compactOutro = false;
  let compactOutroTimer = 0;
  let dockResizePending = false;
  let dockResizeTimer = 0;
  let dockShownCompact = false;
  const safeBox = () => {
    if (typeof window.mySafeViewportBox === "function") return window.mySafeViewportBox();
    const width = Math.max(window.innerWidth || 0, document.documentElement.clientWidth || 0);
    const height = Math.max(window.innerHeight || 0, document.documentElement.clientHeight || 0);
    return { top: 0, left: 0, width, height, origin: { top: 0, left: 0 } };
  };
  const isCompactHead = () => head.classList.contains("chat-head--compact");
  /* Header gọn: mặt bot cỡ thường (61.6px) cao hơn dải header (47.8px), nên ở đó thu về chiều cao header
     trừ 0.2rem mỗi phía và căn giữa dọc, để icon vừa dải trước khi mờ dần. */
  const fitCompactDock = () => {
    const hr = head.getBoundingClientRect();
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    const size = Math.max(24, Math.round(hr.height - 0.4 * rem));
    mid.style.width = `${size}px`;
    mid.style.height = `${size}px`;
    toggle.style.width = `${size}px`;
    toggle.style.height = `${size}px`;
    pinFixedTop(mid, hr.top + (hr.height - size) / 2);
  };
  const dockBot = () => {
    if (!open || !mid.classList.contains("is-docked") || botFlyingIn) return;
    if (dockResizePending) return;
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    /* Giữ transition opacity để icon mờ/hiện dần; top/left không transition nên đặt lại tức thì. */
    mid.style.transition = "opacity 0.25s ease";
    mid.style.left = "calc(var(--safe-left, 0px) + 1ch)";
    if (isCompactHead()) {
      toggle.style.transition = "none";
      fitCompactDock();
      return;
    }
    mid.style.width = "";
    mid.style.height = "";
    if (toggle.style.width) {
      toggle.style.transition = "none";
      toggle.style.width = "";
      toggle.style.height = "";
    }
    pinFixedTop(mid, head.getBoundingClientRect().top + 0.7 * rem);
  };
  /* Header gọn: chiều cao my-safe, làm tròn như dòng đỏ admin, dưới 400px thì gọn, icon thu về còn chữ «Mint bot».
     Từ 400px trở lên thì header thường có icon. Một ngưỡng duy nhất, không trễ.
     (Chỉnh bởi Grok Bot (Coder) — 15/12/2026) */
  const CHAT_COMPACT_MYSAFE_H = 400;
  const syncChatHeadCompact = () => {
    const compact = head.classList.contains("chat-head--compact");
    const safeH = Math.round(Number(safeBox().height) || 0);
    const wantCompact = safeH < CHAT_COMPACT_MYSAFE_H;
    if (wantCompact !== compact) head.classList.toggle("chat-head--compact", wantCompact);
    updateCompactVisuals();
  };
  /* Header gọn: icon bot mờ dần (opacity) nhường chữ «Mint bot», và ngược lại, thay vì ẩn tức thì.
     Trong lúc bay lên / mờ dần khi mở / hiện lại khi đóng thì chưa đổi (các bước đó tự lo). */
  const updateCompactVisuals = () => {
    if (!open || botFlyingIn || compactIntro || compactOutro) return;
    const compact = isCompactHead();
    mid.classList.toggle("chat-bot-compact", compact);
    head.classList.toggle("chat-title-shown", compact);
    /* Đổi cỡ chỗ dock (thường 61.6px ↔ gọn 40px) khi icon đang ẩn/hiện dần:
       sang gọn: đợi icon mờ hẳn rồi mới thu nhỏ; về thường: icon đang ẩn nên đổi ngay trước khi hiện. */
    if (compact !== dockShownCompact) {
      dockShownCompact = compact;
      window.clearTimeout(dockResizeTimer);
      dockResizeTimer = 0;
      dockResizePending = false;
      if (compact) {
        dockResizePending = true;
        dockResizeTimer = window.setTimeout(() => {
          dockResizeTimer = 0;
          dockResizePending = false;
          dockBot();
        }, 280);
      }
    }
  };

  /* Header dính cạnh trên my-safe. Ô nhập dính đáy visual. History kẹp giữa hai cạnh đó. */
  const placeChat = (force) => {
    if (!botForm || !botLog || (!open && !force)) return;
    const box = safeBox();
    const originTop = box.origin && Number.isFinite(box.origin.top) ? box.origin.top : 0;
    const safeTop = box.top + originTop;
    /* Quy tắc: header dính cạnh trên my-safe (không theo visualViewport.offsetTop).
       Ô nhập: cạnh dưới = cạnh dưới visual viewport (lên/xuống theo bàn phím), neo bằng top = đáy visual - cao ô,
       để không phụ thuộc cao layout viewport lúc đo. History kẹp giữa đáy header và đỉnh ô nhập. */
    head.style.right = "auto";
    head.style.left = `${box.left}px`;
    head.style.width = `${Math.round(box.width)}px`;
    pinFixedTop(head, safeTop);
    sizeBotInput();
    fitChatFormPad();
    botForm.style.left = `${box.left}px`;
    botForm.style.right = "auto";
    botForm.style.width = `${Math.round(box.width)}px`;
    const formH = botForm.getBoundingClientRect().height;
    pinFixedTop(botForm, visualBottomPx() - formH);
    syncChatHeadCompact();
    const headBottom = head.getBoundingClientRect().bottom;
    const formTop = botForm.getBoundingClientRect().top;
    botLog.style.right = "auto";
    botLog.style.left = `${box.left}px`;
    botLog.style.width = `${Math.round(box.width)}px`;
    botLog.style.height = `${Math.max(0, Math.round(formTop - headBottom))}px`;
    pinFixedTop(botLog, headBottom);
    if (!dockTimer) dockBot();
  };
  /* Đệm ô vàng: biến chung --chat-form-gap (0.45rem). CSS: trên = gap; dưới = gap + safe-area đáy.
     Bàn phím mở: dải home indicator nằm dưới bàn phím, nên nếu iOS vẫn báo safe-area đáy (~34px) thì bỏ phần đó:
     dưới = gap = trên. Bàn phím đóng → trả về CSS (dưới = gap + safe-area). */
  const fitChatFormPad = () => {
    if (!botForm) return;
    const layout = Math.max(window.innerHeight || 0, document.documentElement.clientHeight || 0);
    const keyboardOpen = layout - visualBottomPx() > 100;
    botForm.style.paddingBottom = keyboardOpen ? "var(--chat-form-gap)" : "";
  };

  window.placeMintChat = () => placeChat(false);

  const followVisual = () => {
    if (!open || busy) return;
    if (pinFrame) return;
    pinFrame = window.requestAnimationFrame(() => {
      pinFrame = 0;
      if (!open) return;
      placeChat(false);
    });
  };

  /* Focus / blur ô nhập: đặt một lần (gộp theo khung hình qua followVisual). */
  const nudgeKeyboard = () => {
    followVisual();
  };

  /* Bay lên (band → header), đối xứng với releaseBot (header → band):
     đo đích TRƯỚC khi bật transition (pinFixedTop đọc rect, nên không được đo khi đang chuyển động),
     đặt bot ở vị trí band không transition, rồi khung hình sau mới bật transition top/left/width/height
     0.45s ease và đặt đích đã đo. Trong lúc bay, dockBot bị chặn (botFlyingIn). */
  const jumpBotIn = () => {
    window.clearTimeout(dockTimer);
    dockTimer = 0;
    if (flyInFrame) window.cancelAnimationFrame(flyInFrame);
    flyInFrame = 0;
    const from = toggle.getBoundingClientRect();
    const faceFrom = { width: from.width, height: from.height };
    botFlyingIn = true;
    mid.style.transition = "none";
    mid.classList.add("is-docked");
    mid.classList.remove("is-small");
    /* Đích: vị trí dock trong header, kích thước nhỏ (--icon). Đo khi chưa có transition. */
    mid.classList.add("is-small");
    mid.style.left = "calc(var(--safe-left, 0px) + 1ch)";
    mid.style.width = "";
    mid.style.height = "";
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    if (isCompactHead()) fitCompactDock();
    else pinFixedTop(mid, head.getBoundingClientRect().top + 0.7 * rem);
    const dest = mid.getBoundingClientRect();
    /* Xuất phát: đúng ô bot ở band. */
    mid.classList.remove("is-small");
    mid.style.top = `${from.top}px`;
    mid.style.left = `${from.left}px`;
    mid.style.width = `${from.width}px`;
    mid.style.height = `${from.height}px`;
    toggle.style.transition = "none";
    toggle.style.width = `${faceFrom.width}px`;
    toggle.style.height = `${faceFrom.height}px`;
    mid.getBoundingClientRect();
    flyInFrame = window.requestAnimationFrame(() => {
      flyInFrame = 0;
      if (!open) return;
      const move = "0.45s ease";
      mid.style.transition = `top ${move}, left ${move}, width ${move}, height ${move}`;
      toggle.style.transition = `width ${move}, height ${move}`;
      mid.style.top = `${dest.top}px`;
      mid.style.left = `${dest.left}px`;
      mid.style.width = `${dest.width}px`;
      mid.style.height = `${dest.height}px`;
      toggle.style.width = `${dest.width}px`;
      toggle.style.height = `${dest.height}px`;
    });
    dockTimer = window.setTimeout(() => {
      dockTimer = 0;
      botFlyingIn = false;
      if (!open) return;
      mid.classList.add("is-small");
      if (!isCompactHead()) {
        toggle.style.transition = "none";
        toggle.style.width = "";
        toggle.style.height = "";
      }
      dockShownCompact = isCompactHead();
      dockBot();
      if (isCompactHead()) {
        /* Đã tới chỗ dock trong header gọn: icon mờ dần, chữ «Mint bot» hiện dần cùng lúc. */
        compactIntro = true;
        mid.classList.add("chat-bot-compact");
        head.classList.add("chat-title-shown");
        window.setTimeout(() => {
          compactIntro = false;
          updateCompactVisuals();
        }, 300);
      }
    }, 500);
  };

  const releaseBot = () => {
    window.clearTimeout(dockTimer);
    dockTimer = 0;
    const from = mid.getBoundingClientRect();
    toggle.style.transition = "none";
    mid.style.transition = "none";
    mid.classList.remove("is-docked", "is-small");
    mid.style.top = "";
    mid.style.left = "";
    mid.style.width = "";
    mid.style.height = "";
    /* Mặt bot có thể còn cỡ inline nếu đóng giữa lúc đang bay lên: bỏ để đo đúng ô bot ở band. */
    toggle.style.width = "";
    toggle.style.height = "";
    const home = mid.getBoundingClientRect();
    mid.classList.add("is-docked");
    mid.style.transform = "none";
    mid.style.top = `${from.top}px`;
    mid.style.left = `${from.left}px`;
    mid.style.width = `${from.width}px`;
    mid.style.height = `${from.height}px`;
    toggle.style.width = `${from.width}px`;
    toggle.style.height = `${from.height}px`;
    mid.getBoundingClientRect();
    window.requestAnimationFrame(() => {
      const move = "0.45s ease";
      mid.style.transition = `top ${move}, left ${move}, width ${move}, height ${move}`;
      toggle.style.transition = `width ${move}, height ${move}`;
      mid.style.top = `${home.top}px`;
      mid.style.left = `${home.left}px`;
      mid.style.width = `${home.width}px`;
      mid.style.height = `${home.height}px`;
      toggle.style.width = `${home.width}px`;
      toggle.style.height = `${home.height}px`;
    });
    window.setTimeout(() => {
      mid.style.transition = "none";
      toggle.style.transition = "none";
      mid.classList.remove("is-docked");
      mid.style.top = "";
      mid.style.left = "";
      mid.style.width = "";
      mid.style.height = "";
      mid.style.transform = "";
      toggle.style.width = "";
      toggle.style.height = "";
      mid.getBoundingClientRect();
      mid.style.transition = "";
      toggle.style.transition = "";
      band.classList.remove("is-chat-open");
      busy = false;
    }, 500);
  };

  /* Thứ tự lớp chat: scrim D0 (nền mờ 50%, dưới cùng) < anchor D0 (scrim+1, trong suốt)
     < history < header < ô nhập < mặt bot dock. z lấy theo z thật của scrim D0 lúc mở,
     nên đúng cả khi mở lại nhiều lần hoặc mở chồng lên cửa sổ khác. */
  const liftChatAboveScrim = () => {
    const scrim = document.querySelector('[data-d0-scrim="mint-chat"]');
    const scrimZ = scrim ? parseInt(getComputedStyle(scrim).zIndex, 10) : NaN;
    if (!Number.isFinite(scrimZ)) return;
    botLog.style.zIndex = String(scrimZ + 2);
    head.style.zIndex = String(scrimZ + 3);
    if (botForm) botForm.style.zIndex = String(scrimZ + 4);
    mid.style.zIndex = String(scrimZ + 5);
  };
  const resetChatLayerZ = () => {
    botLog.style.zIndex = "";
    head.style.zIndex = "";
    if (botForm) botForm.style.zIndex = "";
    mid.style.zIndex = "";
  };

  const openChat = () => {
    if (typeof window.closeSiteNav === "function") window.closeSiteNav();
    band.classList.add("is-chat-open");
    toggle.setAttribute("aria-expanded", "true");
    label?.setAttribute("aria-expanded", "true");
    botLog.removeAttribute("aria-hidden");
    botLog.hidden = false;
    head.hidden = false;
    if (window.MintD0Cluster) {
      window.MintD0Cluster.open({ id: "mint-chat", panel: d0Anchor });
    } else {
      d0Anchor.hidden = false;
    }
    if (botForm) botForm.hidden = false;
    liftChatAboveScrim();
    open = true;
    /* Đặt cờ trước placeChat: nếu mở ở header gọn thì chưa ẩn icon, để icon còn bay từ band lên. */
    botFlyingIn = true;
    placeChat(true);
    jumpBotIn();
    busy = false;
    const y = window.scrollY || 0;
    if (botInput) botInput.focus({ preventScroll: true });
    placeChat(true);
    window.scrollTo(0, y);
    if (botLog.children.length <= 1) botLog.scrollTop = 0;
    ensureChatScrimActivate();
  };

  /** Scrim D0 tạo khi mở — gắn bindActivate một lần (tap đóng, chặn click ma). */
  const ensureChatScrimActivate = () => {
    const scrim = document.querySelector('[data-d0-scrim="mint-chat"]');
    if (!scrim || scrim.dataset.mintChatScrimBound === "1") return;
    scrim.dataset.mintChatScrimBound = "1";
    bindActivate(
      scrim,
      () => {
        if (!open || busy) return;
        busy = true;
        closeChat();
      },
      { suppressClickThrough: true, preventDefault: true }
    );
  };

  const hideOverlay = () => {
    if (botInput) botInput.blur();
    if (window.MintD0Cluster && window.MintD0Cluster.isOpen("mint-chat")) {
      window.MintD0Cluster.close({ id: "mint-chat" });
    } else {
      d0Anchor.hidden = true;
    }
    d0Anchor.setAttribute("aria-hidden", "true");
    head.hidden = true;
    head.classList.remove("chat-head--compact");
    mid.classList.remove("chat-bot-compact");
    head.classList.remove("chat-title-shown");
    window.clearTimeout(dockResizeTimer);
    dockResizeTimer = 0;
    dockResizePending = false;
    dockShownCompact = false;
    head.style.top = "";
    head.style.left = "";
    head.style.right = "";
    head.style.width = "";
    botLog.style.top = "";
    botLog.style.left = "";
    botLog.style.right = "";
    botLog.style.width = "";
    botLog.style.height = "";
    if (botForm) {
      botForm.hidden = true;
      botForm.style.top = "";
      botForm.style.left = "";
      botForm.style.right = "";
      botForm.style.width = "";
      botForm.style.bottom = "";
    }
    botLog.hidden = true;
    botLog.setAttribute("aria-hidden", "true");
    resetChatLayerZ();
    toggle.setAttribute("aria-expanded", "false");
    label?.setAttribute("aria-expanded", "false");
  };

  const finishClose = () => {
    hideOverlay();
    releaseBot();
  };
  const closeChat = () => {
    /* Đóng khi header đang gọn và icon đã ẩn: giữ header, cho chữ «Mint bot» mờ dần trong khi icon
       hiện dần tại chỗ dock, rồi mới thu chat và cho icon bay về band như thường. */
    if (isCompactHead() && mid.classList.contains("chat-bot-compact") && !botFlyingIn) {
      open = false;
      compactOutro = true;
      if (pinFrame) {
        window.cancelAnimationFrame(pinFrame);
        pinFrame = 0;
      }
      if (botInput) botInput.blur();
      head.classList.remove("chat-title-shown");
      mid.classList.remove("chat-bot-compact");
      window.clearTimeout(compactOutroTimer);
      compactOutroTimer = window.setTimeout(() => {
        compactOutroTimer = 0;
        compactOutro = false;
        finishClose();
      }, 270);
      return;
    }
    open = false;
    botFlyingIn = false;
    if (flyInFrame) {
      window.cancelAnimationFrame(flyInFrame);
      flyInFrame = 0;
    }
    if (pinFrame) {
      window.cancelAnimationFrame(pinFrame);
      pinFrame = 0;
    }
    finishClose();
  };

  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", followVisual);
    window.visualViewport.addEventListener("scroll", followVisual);
  }
  if (botInput) {
    botInput.addEventListener("focus", nudgeKeyboard);
    botInput.addEventListener("blur", nudgeKeyboard);
  }
  /* iOS cuộn trang / đổi visual không phải lúc nào cũng bắn visualViewport.scroll. */
  window.addEventListener("scroll", followVisual, { passive: true });
  window.addEventListener("resize", followVisual);
  const closeBtn = panel.querySelector(".mint-bot__close");
  if (closeBtn) {
    bindActivate(closeBtn, (event) => {
      event.stopPropagation();
      if (!open || busy) return;
      busy = true;
      closeChat();
    }, { suppressClickThrough: true });
  }
  if (label) {
    bindActivate(label, () => {
      if (open || busy) return;
      if (isAdminChatLocked()) {
        if (typeof window.closeSiteNav === "function") window.closeSiteNav();
        openAdminChatHistory();
        return;
      }
      toggle.click();
    });
  }

  bindActivate(toggle, () => {
    if (busy) return;
    if (isAdminChatLocked()) {
      if (typeof window.closeSiteNav === "function") window.closeSiteNav();
      openAdminChatHistory();
      return;
    }
    busy = true;
    if (!open) openChat();
    else closeChat();
  }, { suppressClickThrough: true });

  return followVisual;
}

async function bootBot() {
  initMintBotSprite();
  const followMintBotViewport = setupBotToggle();
  if (!botLog || !botForm || !botInput) return;
  scheduleRows = await loadScheduleRows();
  window.addEventListener("mint-admin-change", () => {
    applyAdminChatLock();
    loadScheduleRows().then((rows) => {
      scheduleRows = rows;
    });
  });
  window.addEventListener("mint-draft-ready", () => {
    loadScheduleRows().then((rows) => {
      scheduleRows = rows;
    });
  });
  /* Lời chào chỉ do code, đúng một lần lúc tải trang. Mọi câu khách gửi đi qua AI. */
  session.push({ role: "bot", text: BOT_GREETING });
  addMessage(BOT_GREETING, "bot");

  botInput.addEventListener("input", fitBotInput);
  botInput.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" || event.shiftKey || event.isComposing) return;
    event.preventDefault();
    botForm.requestSubmit();
  });
  fitBotInput();
  window.addEventListener("resize", fitBotInput);

  applyAdminChatLock();

  botForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (isAdminChatLocked()) return;
    const question = botInput.value.trim();
    if (!question) return;
    /* Máy cảm ứng: gửi xong (kể cả bằng Enter) thì bỏ chọn ô nhập để bàn phím ảo tự ẩn, giống bấm nút gửi.
       Máy tính (chuột) giữ focus để gõ tiếp. */
    if (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) botInput.blur();
    botInput.value = "";
    fitBotInput();
    addMessage(question, "user");
    setMintBotPose(MINT_BOT_POSE_TYPING);
    /* Không cuộn trang. … chỉ nhét sau 1s nếu vẫn chờ trả lời. */
    let pending = null;
    const pendingTimer = window.setTimeout(() => {
      pending = document.createElement("p");
      pending.className = "mint-bot__msg mint-bot__msg--bot mint-bot__pending";
      pending.setAttribute("aria-label", "Đang trả lời");
      for (let i = 0; i < 3; i += 1) pending.append(document.createElement("span"));
      botLog.append(pending);
      scrollBotLogToEnd();
    }, 1000);
    let answer;
    try {
      answer = await askBot(question);
    } finally {
      window.clearTimeout(pendingTimer);
      if (pending) pending.remove();
      setMintBotPose(MINT_BOT_POSE_IDLE);
    }
    addMessage(answer, "bot");
    botInput.focus({ preventScroll: true });
    if (typeof followMintBotViewport === "function") followMintBotViewport();
  });
}

bootBot();
