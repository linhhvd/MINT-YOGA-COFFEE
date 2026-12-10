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
  const mid = document.querySelector(".contact__mid");
  const reach = document.querySelector(".contact__reach");
  const panel = document.querySelector("#mint-bot");
  const chat = panel?.querySelector(".mint-bot__chat");
  const labelBtn = panel?.querySelector(".mint-bot__label");
  // Chỉ đo kích thước nút; không gắn handler vào nút điện thoại.
  const icon = document.querySelector(".contact__side .icon-btn--phone")
    || document.querySelector(".contact__side .icon-btn");
  if (!toggle || !mid || !reach || !panel || !chat || !icon) return;

  let busy = false;
  let open = false;

  const scroller = document.scrollingElement || document.documentElement;
  let returnScroll = 0;
  /** Vuốt lịch sử: đừng ghim band hay kéo scrollTop theo từng pixel. */
  let logTouching = false;
  let pinnedKey = "";

  /**
   * Band phủ đúng visual viewport, kể cả khi bàn phím làm offsetTop > 0.
   * Đặt top/left theo offset, rồi nắn bằng transform nếu hộp chưa khớp cạnh trên vùng nhìn.
   * Cùng kích thước thì không ghi style lại.
   */
  const pinBandToVisual = () => {
    const band = reach.closest(".section--contact");
    if (!band || !band.classList.contains("is-tall")) return null;
    const vv = window.visualViewport;
    const width = vv && Number.isFinite(vv.width) && vv.width > 0 ? vv.width : window.innerWidth;
    const height = vv && Number.isFinite(vv.height) && vv.height > 0 ? vv.height : window.innerHeight;
    const offsetTop = vv && Number.isFinite(vv.offsetTop) ? vv.offsetTop : 0;
    const offsetLeft = vv && Number.isFinite(vv.offsetLeft) ? vv.offsetLeft : 0;
    const key = `${Math.round(width)}|${Math.round(height)}|${Math.round(offsetTop)}|${Math.round(offsetLeft)}`;
    if (key === pinnedKey) return { width, height };
    const prev = band.style.transition;
    band.style.transition = "none";
    band.style.setProperty("--band-tall-h", `${height}px`);
    band.style.top = `${offsetTop}px`;
    band.style.left = `${offsetLeft}px`;
    band.style.width = `${width}px`;
    band.style.transform = "";
    band.offsetHeight;
    const rect = band.getBoundingClientRect();
    const dx = -rect.left;
    const dy = -rect.top;
    if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
      band.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
    }
    band.style.transition = prev;
    pinnedKey = key;
    return { width, height };
  };

  const unpinBand = (band) => {
    pinnedKey = "";
    band.style.top = "";
    band.style.left = "";
    band.style.width = "";
    band.style.transform = "";
    band.style.removeProperty("--band-tall-h");
  };

  const layoutBot = () => {
    const reachW = reach.clientWidth;
    const style = getComputedStyle(panel);
    const padLeft = Number.parseFloat(style.paddingLeft) || 0;
    const padRight = Number.parseFloat(style.paddingRight) || 0;
    const phone = window.matchMedia("(max-width: 499px)").matches;
    const band = reach.closest(".section--contact");
    const bandStyle = getComputedStyle(band);
    const reachBox = reach.getBoundingClientRect();
    const fontSize = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    const remToPx = (cssStyle, prop, fallbackRem) => {
      const raw = cssStyle.getPropertyValue(prop).trim();
      const n = Number.parseFloat(raw);
      if (!Number.isFinite(n)) return fallbackRem * fontSize;
      if (/rem$/i.test(raw)) return n * fontSize;
      if (/ch$/i.test(raw)) {
        const probe = document.createElement("span");
        probe.setAttribute("aria-hidden", "true");
        probe.textContent = "0";
        probe.style.cssText = "position:absolute;visibility:hidden;pointer-events:none";
        document.body.appendChild(probe);
        const chPx = probe.getBoundingClientRect().width || fontSize * 0.5;
        probe.remove();
        return n * chPx;
      }
      return n;
    };
    // Khớp --chat-open-pad-* với .mint-bot.is-open để mép bot ngang mép bubble.
    const openPadLeft = remToPx(style, "--chat-open-pad-x", 1);
    const openPadTop = remToPx(style, "--chat-open-pad-top", 0.55);
    const bandGap = remToPx(style, "--chat-band-gap", 0.5);
    // Icon ẩn khi band nở → lấy --icon cho chỗ robot thu nhỏ.
    const measuredIcon = icon.getBoundingClientRect().width;
    const iconW = measuredIcon > 0
      ? measuredIcon
      : remToPx(getComputedStyle(reach), "--icon", 3.35);
    const frame = band.classList.contains("is-tall") ? pinBandToVisual() : null;
    const snapOpen = panel.classList.contains("is-open");
    const prevPanelTransition = panel.style.transition;
    if (snapOpen) panel.style.transition = "none";
    const bandBox = band.getBoundingClientRect();
    const topPad = Number.parseFloat(bandStyle.paddingTop) || 0;
    const bottomPad = Number.parseFloat(bandStyle.paddingBottom) || 0;
    // Lề đứng band ↔ chat; lề ngang = 1/2 lề đứng.
    const gapY = (topPad + bottomPad) / 2;
    const gapX = gapY / 2;
    const bandOpenW = Math.max(0, bandBox.width - 2 * gapX);
    const openW = Math.min(800, bandOpenW);
    const openLeft = bandBox.left - reachBox.left + gapX + (bandOpenW - openW) / 2;
    /* Cao = cả ô xanh (đích --band-tall-h), không lấy cao đang chạy transition. */
    const insetTop = reachBox.top - bandBox.top;
    const bandH = frame ? frame.height : band.getBoundingClientRect().height;
    const openH = Math.max(0, bandH - 2 * bandGap);
    const shift = openLeft + openPadLeft - reachW / 2 + iconW / 2;
    mid.style.setProperty("--bot-shift-to", `${shift}px`);
    mid.style.setProperty("--bot-shift-y-to", `${openPadTop - insetTop + bandGap}px`);
    panel.style.setProperty("--chat-open-top", `${-insetTop + bandGap}px`);
    panel.style.setProperty("--chat-open", `${openH}px`);
    panel.style.setProperty("--chat-open-w", `${Math.round(openW)}px`);
    panel.style.setProperty("--chat-open-left", `${Math.round(openLeft)}px`);
    if (!panel.classList.contains("is-open")) {
      const label = panel.querySelector(".mint-bot__label");
      const closedW = Math.ceil(label.scrollWidth + padLeft + padRight);
      const closedLeft = Math.max(0, (reachW - closedW) / 2);
      const closed = Math.ceil(
        label.offsetHeight + parseFloat(style.paddingTop) + parseFloat(style.paddingBottom)
      );
      panel.style.setProperty("--chat-closed", `${closed}px`);
      panel.style.setProperty("--chat-closed-w", `${closedW}px`);
      panel.style.setProperty("--chat-left", `${closedLeft}px`);
    }
    if (snapOpen) {
      panel.offsetHeight;
      panel.style.transition = prevPanelTransition;
    }
  };

  layoutBot();
  window.addEventListener("resize", layoutBot);
  window.addEventListener("load", layoutBot);
  window.addEventListener("viewport-refresh", layoutBot);
  window.addEventListener("orientationchange", () => {
    window.setTimeout(layoutBot, 280);
  });

  const followVisual = () => {
    if (!open || busy || logTouching) return;
    layoutBot();
  };
  let pinFrame = 0;
  let pinTimers = [];
  /** Safari báo offsetTop = 0 trong sự kiện, vài chục ms sau mới đúng — lần bàn phím thứ hai. */
  const schedulePin = () => {
    if (!open) return;
    if (!pinFrame) {
      pinFrame = window.requestAnimationFrame(() => {
        pinFrame = 0;
        followVisual();
      });
    }
    pinTimers.forEach((id) => window.clearTimeout(id));
    pinTimers = [50, 150, 350].map((ms) => window.setTimeout(followVisual, ms));
  };
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", schedulePin);
    window.visualViewport.addEventListener("scroll", schedulePin, { passive: true });
  }
  document.addEventListener("focusin", schedulePin);
  document.addEventListener("focusout", schedulePin);

  const holdPageScroll = () => {
    if (!open || logTouching) return;
    if (scroller.scrollTop === returnScroll) return;
    const root = document.documentElement;
    const prev = root.style.scrollBehavior;
    root.style.scrollBehavior = "auto";
    scroller.scrollTop = returnScroll;
    root.style.scrollBehavior = prev;
  };
  window.addEventListener("scroll", holdPageScroll, { passive: true });

  const log = panel.querySelector(".mint-bot__log");
  let touchY = 0;
  const bandEl = reach.closest(".section--contact");
  const endLogTouch = () => {
    if (!logTouching) return;
    logTouching = false;
    holdPageScroll();
    followVisual();
  };
  bandEl.addEventListener("touchstart", (event) => {
    touchY = event.touches[0]?.clientY || 0;
    logTouching = !!(log && event.target instanceof Node && log.contains(event.target));
  }, { passive: true });
  bandEl.addEventListener("touchend", (event) => {
    if (event.touches.length === 0) endLogTouch();
  }, { passive: true });
  bandEl.addEventListener("touchcancel", endLogTouch, { passive: true });
  bandEl.addEventListener("touchmove", (event) => {
    if (!open) return;
    const y = event.touches[0]?.clientY || 0;
    const dy = y - touchY;
    touchY = y;
    if (log && event.target instanceof Node && log.contains(event.target)) {
      const canUp = log.scrollTop > 0;
      const canDown = log.scrollTop + log.clientHeight < log.scrollHeight - 1;
      if ((dy > 0 && canUp) || (dy < 0 && canDown)) return;
    }
    event.preventDefault();
  }, { passive: false });

  bindActivate(
    panel,
    () => {
      if (open || busy) return;
      toggle.click();
    },
    {
      shouldHandle: (event) =>
        !open && !busy && !event.target.closest(".mint-bot__chat"),
    }
  );

  const outsideChat = (event) => {
    const target = event.target;
    if (!(target instanceof Node)) return true;
    return !(panel.contains(target) || mid.contains(target));
  };
  document.addEventListener("pointerup", (event) => {
    if (!open || busy) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if (!outsideChat(event)) return;
    event.preventDefault();
    event.stopPropagation();
    toggle.click();
  }, true);
  document.addEventListener("click", (event) => {
    if (!open || !outsideChat(event)) return;
    event.preventDefault();
    event.stopPropagation();
  }, true);

  const closeBtn = panel.querySelector(".mint-bot__close");
  if (closeBtn) {
    bindActivate(closeBtn, (event) => {
      event.stopPropagation();
      if (!open || busy) return;
      toggle.click();
    });
  }

  bindActivate(toggle, async () => {
    if (busy) return;
    busy = true;
    layoutBot();
    const band = reach.closest(".section--contact");
    if (!open) {
      if (typeof window.closeSiteNav === "function") window.closeSiteNav();
      toggle.setAttribute("aria-expanded", "true");
      labelBtn?.setAttribute("aria-expanded", "true");
      returnScroll = scroller.scrollTop;
      if (window.MintPageScrollLock) {
        window.MintPageScrollLock.lock();
        window.MintPageScrollLock.bindTouchShield(document.documentElement);
      }
      document.documentElement.classList.add("is-chat-flow");
      band.classList.add("is-tall");
      pinBandToVisual();
      layoutBot();
      mid.classList.add("is-small", "is-left");
      panel.classList.add("is-open");
      chat.inert = false;
      chat.removeAttribute("aria-hidden");
      open = true;
      busy = false;
      if (botInput) botInput.focus({ preventScroll: true });
      schedulePin();
      if (botLog && botLog.children.length <= 1) botLog.scrollTop = 0;
      return;
    }
    open = false;
    pinTimers.forEach((id) => window.clearTimeout(id));
    pinTimers = [];
    if (pinFrame) {
      window.cancelAnimationFrame(pinFrame);
      pinFrame = 0;
    }
    if (botInput) botInput.blur();
    const root = document.documentElement;
    root.style.overflowAnchor = "none";
    unpinBand(band);
    band.classList.remove("is-tall");
    document.documentElement.classList.remove("is-chat-flow");
    if (window.MintPageScrollLock) window.MintPageScrollLock.unlock();
    const prevScroll = root.style.scrollBehavior;
    root.style.scrollBehavior = "auto";
    scroller.scrollTop = returnScroll;
    root.style.scrollBehavior = prevScroll;
    window.requestAnimationFrame(() => {
      root.style.scrollBehavior = "auto";
      scroller.scrollTop = returnScroll;
      root.style.scrollBehavior = prevScroll;
      root.style.overflowAnchor = "";
    });
    panel.classList.remove("is-open");
    chat.inert = true;
    chat.setAttribute("aria-hidden", "true");
    mid.classList.remove("is-left", "is-small");
    layoutBot();
    toggle.setAttribute("aria-expanded", "false");
    labelBtn?.setAttribute("aria-expanded", "false");
    busy = false;
  });
  return schedulePin;
}

async function bootBot() {
  const followMintBotViewport = setupBotToggle();
  if (!botLog || !botForm || !botInput) return;
  scheduleRows = await loadScheduleRows();
  /* Lời chào chỉ do code, đúng một lần lúc tải trang. Mọi câu khách gửi đi qua AI. */
  session.push({ role: "bot", text: BOT_GREETING });
  addMessage(BOT_GREETING, "bot");

  botForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const question = botInput.value.trim();
    if (!question) return;
    botInput.value = "";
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
