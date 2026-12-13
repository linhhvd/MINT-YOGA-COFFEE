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

/** Ô nhập cao theo số dòng. Cao thêm thì vùng lịch sử chat thấp lại. */
function fitBotInput() {
  if (!botInput) return;
  const chat = document.querySelector("#chat-overlay .mint-bot__chat-in");
  const mark = chat ? chat.querySelector(".mint-bot__mark") : null;
  botInput.style.height = "auto";
  const oneLine = botInput.scrollHeight;
  const room = chat
    ? Math.max(oneLine, chat.clientHeight - (mark ? mark.offsetHeight : 0) - 72)
    : oneLine;
  const next = Math.min(botInput.scrollHeight, room);
  botInput.style.height = `${next}px`;
  botInput.style.overflowY = botInput.scrollHeight > next + 1 ? "auto" : "hidden";
  syncChatPadFromDom();
}

function syncChatPadFromDom() {
  const overlay = document.querySelector("#chat-overlay");
  const form = document.querySelector("#mint-bot-form");
  const pad = document.querySelector("#mint-bot-pad");
  if (!overlay || overlay.hidden || !form || form.hidden || !pad) return;
  const formBox = form.getBoundingClientRect();
  pad.style.height = `${Math.max(0, Math.round(overlay.getBoundingClientRect().bottom - formBox.bottom))}px`;
  if (botLog) botLog.style.paddingBottom = `${Math.round(formBox.height)}px`;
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
  const overlay = document.querySelector("#chat-overlay");
  const panel = document.querySelector("#mint-bot");
  const chat = panel?.querySelector(".mint-bot__chat");
  if (!toggle || !mid || !reach || !band || !overlay || !panel || !chat) return;

  let busy = false;
  let open = false;
  let pinFrame = 0;
  let dockTimer = 0;
  let closedCoverPx = 0;
  const layoutCoverPx = () =>
    Math.max(window.innerHeight || 0, document.documentElement.clientHeight || 0);
  const visualBottomPx = () => {
    const vv = window.visualViewport;
    if (!vv || !(vv.height > 0)) return layoutCoverPx();
    const offTop = Number.isFinite(vv.offsetTop) ? vv.offsetTop : 0;
    return offTop + vv.height;
  };
  /* Lần mở bàn phím sau, iOS có thể kéo bottom:0 lên đáy visual viewport.
     Giữ overlay cao bằng lúc chưa có bàn phím, để đáy vẫn tới bàn phím. */
  const syncOverlayCover = () => {
    if (!open && overlay.hidden) return;
    const layout = layoutCoverPx();
    const visualBottom = visualBottomPx();
    if (!(visualBottom < layout)) closedCoverPx = Math.max(closedCoverPx, layout, visualBottom);
    const cover = Math.max(closedCoverPx, layout, visualBottom);
    overlay.style.top = "0px";
    overlay.style.bottom = "auto";
    overlay.style.height = `${Math.round(cover)}px`;
  };
  const syncChatPad = () => {
    const pad = document.querySelector("#mint-bot-pad");
    if (!pad || !botForm || overlay.hidden) return;
    const formBox = botForm.getBoundingClientRect();
    const overlayBottom = overlay.getBoundingClientRect().bottom;
    pad.style.height = `${Math.max(0, Math.round(overlayBottom - formBox.bottom))}px`;
    if (botLog) botLog.style.paddingBottom = `${Math.round(formBox.height)}px`;
  };
  const placeComposer = (force) => {
    if (!botForm || (!open && !force)) return;
    syncOverlayCover();
    /* Đặt đáy ô nhập đúng đáy visual viewport, đo lại vì iOS đổi gốc fixed. */
    const target = visualBottomPx();
    botForm.style.bottom = "0px";
    const seated = botForm.getBoundingClientRect().bottom;
    let lift = Math.max(0, Math.round(seated - target));
    botForm.style.bottom = `${lift}px`;
    const drift = Math.round(botForm.getBoundingClientRect().bottom - target);
    if (drift !== 0) {
      lift = Math.max(0, lift + drift);
      botForm.style.bottom = `${lift}px`;
    }
    syncChatPad();
  };

  const followVisual = () => {
    if (!open || busy) return;
    if (pinFrame) return;
    pinFrame = window.requestAnimationFrame(() => {
      pinFrame = 0;
      if (!open) return;
      placeComposer(false);
    });
  };

  const nudgeKeyboard = () => {
    [0, 80, 200, 400, 700].forEach((ms) => {
      window.setTimeout(() => {
        if (open) placeComposer(false);
      }, ms);
    });
  };

  const stickBotSoon = () => {
    window.clearTimeout(dockTimer);
    dockTimer = window.setTimeout(() => {
      dockTimer = 0;
      if (!open) return;
      mid.style.transition = "none";
      mid.style.top = `calc(${overlay.style.top || "0px"} + 0.7rem)`;
      mid.style.left = "calc(var(--safe-left, 0px) + 1ch)";
      mid.style.width = "";
      mid.style.height = "";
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
      mid.style.transition = "";
      mid.style.top = `calc(${overlay.style.top || "0px"} + 0.7rem)`;
      mid.style.left = "calc(var(--safe-left, 0px) + 1ch)";
      mid.style.width = "";
      mid.style.height = "";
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

  const openChat = () => {
    if (typeof window.closeSiteNav === "function") window.closeSiteNav();
    band.classList.add("is-chat-open");
    toggle.setAttribute("aria-expanded", "true");
    label?.setAttribute("aria-expanded", "true");
    chat.removeAttribute("aria-hidden");
    if (window.MintD0Cluster) {
      window.MintD0Cluster.open({ id: "mint-chat", panel: overlay });
    } else {
      overlay.hidden = false;
    }
    if (botForm) {
      botForm.hidden = false;
      botForm.style.zIndex = String((Number(overlay.style.zIndex) || 90000) + 1);
    }
    closedCoverPx = layoutCoverPx();
    placeComposer(true);
    jumpBotIn();
    open = true;
    busy = false;
    const y = window.scrollY || 0;
    if (botInput) botInput.focus({ preventScroll: true });
    placeComposer(true);
    window.scrollTo(0, y);
    if (botLog && botLog.children.length <= 1) botLog.scrollTop = 0;
  };

  const hideOverlay = () => {
    if (botInput) botInput.blur();
    if (window.MintD0Cluster && window.MintD0Cluster.isOpen("mint-chat")) {
      window.MintD0Cluster.close({ id: "mint-chat" });
    } else {
      overlay.hidden = true;
    }
    overlay.style.top = "";
    overlay.style.bottom = "";
    overlay.style.height = "";
    closedCoverPx = 0;
    if (botForm) {
      botForm.hidden = true;
      botForm.style.bottom = "";
      botForm.style.zIndex = "";
    }
    chat.setAttribute("aria-hidden", "true");
    toggle.setAttribute("aria-expanded", "false");
    label?.setAttribute("aria-expanded", "false");
  };

  const closeChat = () => {
    open = false;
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
