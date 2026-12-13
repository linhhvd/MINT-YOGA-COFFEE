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

const visualBottomPx = () => {
  const layout = Math.max(window.innerHeight || 0, document.documentElement.clientHeight || 0);
  const vv = window.visualViewport;
  if (!vv || !(vv.height > 0)) return layout;
  const offTop = Number.isFinite(vv.offsetTop) ? vv.offsetTop : 0;
  return offTop + vv.height;
};

/** Cạnh trên visual viewport trong tọa độ client (iOS kéo visual khi mở bàn phím nên có thể > 0). */
const visualTopPx = () => {
  const vv = window.visualViewport;
  if (!vv || !(vv.height > 0)) return 0;
  return Number.isFinite(vv.offsetTop) ? Math.max(0, vv.offsetTop) : 0;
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

function botRequestUrl(question, base = BOT_URL) {
  let prior = session.slice(-6);
  const now = vietnamNowIso();
  const build = (history) =>
    `${base}?q=${encodeURIComponent(question)}&h=${encodeURIComponent(JSON.stringify(history))}&now=${encodeURIComponent(now)}`;
  let url = build(prior);
  while (prior.length && url.length > 6000) {
    prior = prior.slice(1);
    url = build(prior);
  }
  return url;
}

async function askBot(question) {
  if (!BOT_URL) {
    const answer = answerFromKnowledge(question);
    session.push({ role: "user", text: question });
    session.push({ role: "bot", text: answer });
    return answer;
  }
  try {
    const response = await fetch(botRequestUrl(question, BOT_URL));
    if (!response.ok) throw new Error(String(response.status));
    const data = await response.json();
    const answer = (data.answer || "").trim().replace(/^Đáp:\s*/i, "") || answerFromKnowledge(question);
    session.push({ role: "user", text: question });
    session.push({ role: "bot", text: answer });
    return answer;
  } catch (error) {
    const answer = answerFromKnowledge(question);
    session.push({ role: "user", text: question });
    session.push({ role: "bot", text: answer });
    return answer;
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
  const safeBox = () => {
    if (typeof window.mySafeViewportBox === "function") return window.mySafeViewportBox();
    const width = Math.max(window.innerWidth || 0, document.documentElement.clientWidth || 0);
    const height = Math.max(window.innerHeight || 0, document.documentElement.clientHeight || 0);
    return { top: 0, left: 0, width, height, origin: { top: 0, left: 0 } };
  };
  const dockBot = () => {
    if (!open || !mid.classList.contains("is-docked")) return;
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    mid.style.transition = "none";
    mid.style.left = "calc(var(--safe-left, 0px) + 1ch)";
    mid.style.width = "";
    mid.style.height = "";
    pinFixedTop(mid, head.getBoundingClientRect().top + 0.7 * rem);
  };
  /* Header dính cạnh trên my-safe. Ô nhập dính đáy visual. History kẹp giữa hai cạnh đó. */
  const placeChat = (force) => {
    if (!botForm || !botLog || (!open && !force)) return;
    const box = safeBox();
    const originTop = box.origin && Number.isFinite(box.origin.top) ? box.origin.top : 0;
    const safeTop = box.top + originTop;
    /* Header dính cạnh trên visual (iOS kéo visual lên/xuống khi bàn phím mở: header vẫn thấy được).
       Ô nhập dính đáy visual, neo bằng top (không bằng bottom) để không phụ thuộc cao layout viewport lúc đo. */
    const visTop = visualTopPx();
    head.style.right = "auto";
    head.style.left = `${box.left}px`;
    head.style.width = `${Math.round(box.width)}px`;
    pinFixedTop(head, safeTop + visTop);
    sizeBotInput();
    botForm.style.left = `${box.left}px`;
    botForm.style.right = "auto";
    botForm.style.width = `${Math.round(box.width)}px`;
    const formH = botForm.getBoundingClientRect().height;
    const headBottomNow = head.getBoundingClientRect().bottom;
    pinFixedTop(botForm, Math.max(headBottomNow, visualBottomPx() - formH));
    const headBottom = head.getBoundingClientRect().bottom;
    const formTop = botForm.getBoundingClientRect().top;
    botLog.style.right = "auto";
    botLog.style.left = `${box.left}px`;
    botLog.style.width = `${Math.round(box.width)}px`;
    botLog.style.height = `${Math.max(0, Math.round(formTop - headBottom))}px`;
    pinFixedTop(botLog, headBottom);
    if (!dockTimer) dockBot();
    paintChatDebug();
  };
  window.placeMintChat = () => placeChat(false);

  /* Chữ ký số đo: đổi là đặt lại. Ngoài ra đáy ô nhập lệch đáy visual cũng là đặt lại. */
  let settleFrame = 0;
  let settleUntil = 0;
  let settleSig = "";
  const chatSig = () => {
    const vv = window.visualViewport;
    return [
      vv ? Math.round(vv.offsetTop * 10) : "-",
      vv ? Math.round(vv.height * 10) : "-",
      vv ? Math.round(vv.scale * 100) : "-",
      window.innerHeight,
      Math.round(window.scrollY || 0),
    ].join("|");
  };
  const chatFormDrift = () => {
    if (!botForm || botForm.hidden) return 0;
    return Math.round(botForm.getBoundingClientRect().bottom - visualBottomPx());
  };
  /* iOS đổi visual viewport / cuộn trang nhiều nhịp sau focus (có khi không bắn sự kiện).
     Sau mỗi focus / blur / resize / scroll: quét mỗi khung hình, ít nhất ms, kéo dài thêm 400ms mỗi lần số đo đổi. */
  const settleChat = (ms) => {
    settleUntil = Math.max(settleUntil, window.performance.now() + (ms || 1400));
    if (settleFrame) return;
    settleSig = "";
    const tick = () => {
      settleFrame = 0;
      if (!open) return;
      const sig = chatSig();
      if (sig !== settleSig || chatFormDrift() !== 0) {
        settleSig = sig;
        placeChat(false);
        settleUntil = Math.max(settleUntil, window.performance.now() + 400);
      }
      if (window.performance.now() < settleUntil) settleFrame = window.requestAnimationFrame(tick);
    };
    settleFrame = window.requestAnimationFrame(tick);
  };
  /* Lưới an toàn: trong lúc chat mở, mỗi 300ms soát số đo; lệch thì quét lại (khi iOS không bắn sự kiện). */
  let watchTimer = 0;
  const watchChat = () => {
    if (watchTimer) return;
    watchTimer = window.setInterval(() => {
      if (!open) return;
      if (chatSig() !== settleSig || chatFormDrift() !== 0) settleChat(400);
    }, 300);
  };
  const unwatchChat = () => {
    window.clearInterval(watchTimer);
    watchTimer = 0;
  };

  /* ?chatdebug=1: bảng số đo nhỏ trên iPhone, để chụp màn hình khi ô nhập mất. Mặc định tắt. */
  let debugEl = null;
  const paintChatDebug = () => {
    if (!/[?&]chatdebug=1\b/.test(window.location.search)) return;
    if (!debugEl) {
      debugEl = document.createElement("pre");
      debugEl.style.cssText =
        "position:fixed;left:0;top:50%;margin:0;padding:2px 4px;font:10px/1.2 monospace;color:#0f0;" +
        "background:rgba(0,0,0,.75);pointer-events:none;z-index:2147483647;white-space:pre";
      document.documentElement.append(debugEl);
    }
    if (!open) {
      debugEl.hidden = true;
      return;
    }
    debugEl.hidden = false;
    const vv = window.visualViewport;
    const f = botForm.getBoundingClientRect();
    const h = head.getBoundingClientRect();
    const l = botLog.getBoundingClientRect();
    debugEl.textContent =
      `vv top ${vv ? vv.offsetTop.toFixed(1) : "-"} h ${vv ? vv.height.toFixed(1) : "-"} sc ${vv ? vv.scale.toFixed(2) : "-"}\n` +
      `inner ${window.innerHeight} scrollY ${Math.round(window.scrollY || 0)}\n` +
      `head ${h.top.toFixed(0)}-${h.bottom.toFixed(0)} log ${l.top.toFixed(0)}-${l.bottom.toFixed(0)}\n` +
      `form ${f.top.toFixed(0)}-${f.bottom.toFixed(0)} vBottom ${visualBottomPx().toFixed(0)}`;
  };

  const followVisual = () => {
    if (!open || busy) return;
    settleChat(600);
    if (pinFrame) return;
    pinFrame = window.requestAnimationFrame(() => {
      pinFrame = 0;
      if (!open) return;
      placeChat(false);
    });
  };

  const nudgeKeyboard = () => {
    settleChat(2000);
    [0, 50, 120, 250, 500, 900].forEach((ms) => {
      window.setTimeout(() => {
        if (open) placeChat(false);
      }, ms);
    });
  };

  const stickBotSoon = () => {
    window.clearTimeout(dockTimer);
    dockTimer = window.setTimeout(() => {
      dockTimer = 0;
      dockBot();
    }, 480);
  };

  const jumpBotIn = () => {
    const from = toggle.getBoundingClientRect();
    mid.classList.add("is-docked", "is-small");
    mid.style.transition = "none";
    mid.style.top = `${from.top}px`;
    mid.style.left = `${from.left}px`;
    mid.style.width = `${from.width}px`;
    mid.style.height = `${from.height}px`;
    mid.getBoundingClientRect();
    window.requestAnimationFrame(() => {
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      mid.style.transition = "";
      mid.style.left = "calc(var(--safe-left, 0px) + 1ch)";
      mid.style.width = "";
      mid.style.height = "";
      pinFixedTop(mid, head.getBoundingClientRect().top + 0.7 * rem);
      stickBotSoon();
    });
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
    placeChat(true);
    jumpBotIn();
    busy = false;
    const y = window.scrollY || 0;
    if (botInput) botInput.focus({ preventScroll: true });
    placeChat(true);
    window.scrollTo(0, y);
    if (botLog.children.length <= 1) botLog.scrollTop = 0;
    settleChat(1400);
    watchChat();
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

  const closeChat = () => {
    open = false;
    if (settleFrame) {
      window.cancelAnimationFrame(settleFrame);
      settleFrame = 0;
    }
    settleUntil = 0;
    unwatchChat();
    paintChatDebug();
    if (pinFrame) {
      window.cancelAnimationFrame(pinFrame);
      pinFrame = 0;
    }
    hideOverlay();
    releaseBot();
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
      toggle.click();
    }, { suppressClickThrough: true });
  }
  if (label) {
    bindActivate(label, () => {
      if (open || busy) return;
      toggle.click();
    });
  }
  document.addEventListener("pointerup", (event) => {
    if (!open || busy) return;
    const scrim = document.querySelector('[data-d0-scrim="mint-chat"]');
    if (!scrim || event.target !== scrim) return;
    event.preventDefault();
    toggle.click();
  }, true);

  bindActivate(toggle, () => {
    if (busy) return;
    busy = true;
    if (!open) openChat();
    else closeChat();
  });

  return followVisual;
}

async function bootBot() {
  const followMintBotViewport = setupBotToggle();
  if (!botLog || !botForm || !botInput) return;
  scheduleRows = await loadScheduleRows();
  window.addEventListener("mint-admin-change", () => {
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

  botForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const question = botInput.value.trim();
    if (!question) return;
    botInput.value = "";
    fitBotInput();
    addMessage(question, "user");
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
    const answer = await askBot(question);
    window.clearTimeout(pendingTimer);
    if (pending) pending.remove();
    addMessage(answer, "bot");
    botInput.focus({ preventScroll: true });
    if (typeof followMintBotViewport === "function") followMintBotViewport();
  });
}

bootBot();
