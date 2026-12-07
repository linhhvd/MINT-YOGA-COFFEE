/** Cloudflare Worker `/bot` — Gemini key chỉ trên Worker (không qua Apps Script). */
const BOT_URL = "https://mint-oauth-exchange.linh-hvd.workers.dev/bot";
/** Khi proxy host `/bot` đã chạy, thử cùng origin trước (Simple Browser / Cursor). */
const BOT_URL_SAME_ORIGIN =
  typeof location !== "undefined" &&
  location.hostname === "mint-yoga-coffee.linh-hvd.workers.dev"
    ? `${location.origin}/bot`
    : "";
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
    let response = await fetch(botRequestUrl(question, BOT_URL));
    if (
      !response.ok &&
      BOT_URL_SAME_ORIGIN &&
      BOT_URL_SAME_ORIGIN !== BOT_URL
    ) {
      response = await fetch(botRequestUrl(question, BOT_URL_SAME_ORIGIN));
    }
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

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const motionMs = 620;
  let busy = false;
  let open = false;

  const wait = (ms) => new Promise((resolve) => {
    window.setTimeout(resolve, reduceMotion ? 0 : ms);
  });

  const scroller = document.scrollingElement || document.documentElement;
  let returnScroll = 0;

  /** Hộp my-safe (client). Thiếu helper thì lấy visual viewport. */
  const safeViewport = () => {
    if (typeof mySafeViewportBox === "function") return mySafeViewportBox();
    const vv = window.visualViewport;
    const top = vv ? vv.offsetTop : 0;
    const height = vv ? vv.height : window.innerHeight;
    return { top, height, bottom: top + height, origin: { top: 0 } };
  };

  /** Đáy my-safe theo tọa độ client (cùng hệ getBoundingClientRect). */
  const safeClientBottom = () => {
    const box = safeViewport();
    const originTop = box.origin && Number.isFinite(box.origin.top) ? box.origin.top : 0;
    return box.bottom + originTop;
  };

  /** Cao band nở = đúng chiều cao my-safe viewport. */
  const measureTallBand = () => Math.max(0, safeViewport().height);
  /** Cao lúc chat mở, trước khi bàn phím ảo che. */
  let fullOpenHeight = 0;
  /** scrollTop lúc ô đã phủ viewport — iOS hay kéo trang khi focus ô nhập. */
  let pinnedScroll = null;

  /**
   * Bàn phím ảo: visual viewport thấp hơn lúc mở > 140px.
   * fullOpenHeight giữ mốc trước khi phím mở (không lấy my-safe lúc này,
   * vì my-safe cũng co theo visual viewport).
   */
  const keyboardOpen = () => {
    const vv = window.visualViewport;
    if (!vv || !Number.isFinite(vv.height) || fullOpenHeight <= 0) return false;
    return fullOpenHeight - vv.height > 140;
  };

  /**
   * Hộp fixed phủ đúng vùng đang nhìn.
   * getBoundingClientRect của fixed;top:0 là gốc layout trong tọa độ client.
   * Edge/Chrome iOS: gốc đó âm khi bàn phím đẩy visual viewport xuống
   * (ô nằm trên màn, trang lọt giữa ô và phím). top = -origin kéo ô về mép trên.
   * Safari: origin ≈ 0, top giữ 0.
   */
  const keyboardBox = () => {
    const vv = window.visualViewport;
    const origin = typeof fixedLayoutOriginInClientSpace === "function"
      ? fixedLayoutOriginInClientSpace()
      : { top: 0, left: 0 };
    return {
      top: -origin.top,
      left: -origin.left,
      width: vv && Number.isFinite(vv.width) ? vv.width : window.innerWidth,
      height: vv && Number.isFinite(vv.height) ? vv.height : measureTallBand(),
    };
  };

  /** Cao đang thấy: bàn phím mở thì lấy visual viewport, đóng thì full my-safe. */
  const openBandHeight = () => {
    const now = measureTallBand();
    const vv = window.visualViewport;
    const seen = vv && Number.isFinite(vv.height) ? vv.height : now;
    if (!keyboardOpen()) {
      if (seen > fullOpenHeight) fullOpenHeight = seen;
      return now;
    }
    return seen;
  };

  const applyTallBandVar = () => {
    const band = reach.closest(".section--contact");
    if (!band) return measureTallBand();
    const tallH = band.classList.contains("is-vv") ? openBandHeight() : measureTallBand();
    band.style.setProperty("--band-tall-h", `${tallH}px`);
    return tallH;
  };

  const bandHeight = (tall) => {
    if (tall) return applyTallBandVar();
    const probe = document.createElement("div");
    probe.style.cssText = "position:fixed;left:0;top:0;visibility:hidden;pointer-events:none;box-sizing:border-box;";
    /* Band thu: cùng cao mọi màn (khớp CSS .section--contact). */
    probe.style.height = "calc(20.45rem * 0.75)";
    document.body.appendChild(probe);
    const height = probe.offsetHeight;
    probe.remove();
    return height;
  };

  const trackBand = (band, from, to, place) => new Promise((resolve) => {
    const root = document.documentElement;
    root.style.scrollBehavior = "auto";
    if (reduceMotion || Math.abs(to - from) < 1) {
      place(1);
      root.style.scrollBehavior = "";
      resolve();
      return;
    }
    const started = performance.now();
    const step = () => {
      const height = band.offsetHeight;
      const progress = Math.min(1, Math.max(0, (height - from) / (to - from)));
      place(progress);
      if (Math.abs(height - to) <= 1 || performance.now() - started > 1000) {
        place(1);
        root.style.scrollBehavior = "";
        resolve();
        return;
      }
      window.requestAnimationFrame(step);
    };
    window.requestAnimationFrame(step);
  });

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
    // Icon ẩn khi band nở → lấy --icon cho chỗ robot thu nhỏ.
    const measuredIcon = icon.getBoundingClientRect().width;
    const iconW = measuredIcon > 0
      ? measuredIcon
      : remToPx(getComputedStyle(reach), "--icon", 3.35);
    if (band.classList.contains("is-tall") || panel.classList.contains("is-open")) {
      applyTallBandVar();
    }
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
    const openH = band.classList.contains("is-vv") ? openBandHeight() : measureTallBand();
    const shift = openLeft + openPadLeft - reachW / 2 + iconW / 2;
    mid.style.setProperty("--bot-shift-to", `${shift}px`);
    mid.style.setProperty("--bot-shift-y-to", `${openPadTop - insetTop}px`);
    panel.style.setProperty("--chat-open-top", `${-insetTop}px`);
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
  };

  layoutBot();
  window.addEventListener("resize", layoutBot);
  window.addEventListener("load", layoutBot);
  window.addEventListener("viewport-refresh", layoutBot);
  window.addEventListener("orientationchange", () => {
    window.setTimeout(layoutBot, 280);
  });

  let followTimers = [];
  /** Bàn phím ảo: phủ đúng vùng nhìn; đóng phím thì trả full my-safe. */
  const followVisualViewport = () => {
    if (!open || busy) return;
    const band = reach.closest(".section--contact");
    if (!band || !band.classList.contains("is-tall")) return;
    if (pinnedScroll != null && Math.abs(scroller.scrollTop - pinnedScroll) > 0.5) {
      scroller.scrollTop = pinnedScroll;
    }
    band.style.transition = "none";
    panel.style.transition = "none";
    if (keyboardOpen()) {
      const box = keyboardBox();
      band.classList.add("is-kb");
      band.style.setProperty("--band-vv-top", `${box.top}px`);
      band.style.setProperty("--band-vv-left", `${box.left}px`);
      band.style.setProperty("--band-vv-w", `${box.width}px`);
      band.style.setProperty("--band-tall-h", `${box.height}px`);
    } else {
      band.classList.remove("is-kb");
      band.style.removeProperty("--band-vv-top");
      band.style.removeProperty("--band-vv-left");
      band.style.removeProperty("--band-vv-w");
    }
    layoutBot();
    band.offsetHeight;
    band.style.transition = "";
    panel.style.transition = "";
  };
  const scheduleFollow = () => {
    followTimers.forEach((id) => window.clearTimeout(id));
    followVisualViewport();
    followTimers = [80, 350, 800].map((ms) => window.setTimeout(followVisualViewport, ms));
  };
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", scheduleFollow);
    window.visualViewport.addEventListener("scroll", scheduleFollow);
  }
  window.addEventListener("resize", () => {
    if (open && !busy) scheduleFollow();
  });
  scroller.addEventListener("scroll", () => {
    if (!open || busy || pinnedScroll == null) return;
    if (Math.abs(scroller.scrollTop - pinnedScroll) > 0.5) scroller.scrollTop = pinnedScroll;
  }, { passive: true });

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

  let pageLocked = false;
  const botPageOn = () => document.documentElement.classList.contains("is-mint-bot-open");
  const outsideBot = (event) => {
    const target = event.target;
    if (!(target instanceof Node)) return true;
    return !(panel.contains(target) || mid.contains(target));
  };
  const lockBotPage = () => {
    document.documentElement.classList.add("is-mint-bot-open");
    if (pageLocked) return;
    pageLocked = true;
    window.MintPageScrollLock?.lock();
  };
  const unlockBotPage = () => {
    document.documentElement.classList.remove("is-mint-bot-open");
    if (!pageLocked) return;
    pageLocked = false;
    window.MintPageScrollLock?.unlock();
  };
  /* Capture: bấm/chạm ngoài ô đóng chat và không kích menu, link, header. */
  document.addEventListener("pointerup", (event) => {
    if (!open || busy) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if (!outsideBot(event)) return;
    event.preventDefault();
    event.stopPropagation();
    toggle.click();
  }, true);
  document.addEventListener("click", (event) => {
    if (!botPageOn() || !outsideBot(event)) return;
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
      const from = band.offsetHeight;
      const to = bandHeight(true);
      // Neo đáy band → đáy my-safe: nở từ dưới lên, cao hết viewport.
      const startBottom = band.getBoundingClientRect().bottom;
      const visibleBottom = safeClientBottom();
      const edge = () => band.getBoundingClientRect().bottom;
      band.classList.add("is-tall");
      await trackBand(band, from, to, (progress) => {
        const desired = startBottom + (visibleBottom - startBottom) * progress;
        scroller.scrollTop += edge() - desired;
      });
      scroller.scrollTop += edge() - safeClientBottom();
      layoutBot();
      mid.classList.add("is-small", "is-left");
      panel.classList.add("is-open");
      lockBotPage();
      band.style.transition = "none";
      layoutBot();
      band.offsetHeight;
      scroller.scrollTop += edge() - safeClientBottom();
      band.style.transition = "";
      chat.inert = false;
      chat.removeAttribute("aria-hidden");
      await wait(motionMs);
      fullOpenHeight = measureTallBand();
      pinnedScroll = scroller.scrollTop;
      band.classList.add("is-vv");
      open = true;
      busy = false;
      followVisualViewport();
      if (botInput) botInput.focus({ preventScroll: true });
      if (botLog && botLog.children.length <= 1) botLog.scrollTop = 0;
      return;
    }
    if (botInput) botInput.blur();
    followTimers.forEach((id) => window.clearTimeout(id));
    followTimers = [];
    fullOpenHeight = 0;
    pinnedScroll = null;
    band.classList.remove("is-vv", "is-kb");
    band.style.removeProperty("--band-vv-top");
    band.style.removeProperty("--band-vv-left");
    band.style.removeProperty("--band-vv-w");
    panel.classList.remove("is-open");
    chat.inert = true;
    chat.setAttribute("aria-hidden", "true");
    mid.classList.remove("is-left", "is-small");
    await wait(motionMs);
    const from = band.offsetHeight;
    const to = bandHeight(false);
    const scrollStart = scroller.scrollTop;
    band.classList.remove("is-tall");
    await trackBand(band, from, to, (progress) => {
      scroller.scrollTop = returnScroll + (scrollStart - returnScroll) * (1 - progress);
    });
    layoutBot();
    unlockBotPage();
    toggle.setAttribute("aria-expanded", "false");
    labelBtn?.setAttribute("aria-expanded", "false");
    open = false;
    busy = false;
  });
  return scheduleFollow;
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
    /* Không cuộn trang. … chỉ nhét sau 3s nếu vẫn chờ trả lời. */
    let pending = null;
    const pendingTimer = window.setTimeout(() => {
      pending = document.createElement("p");
      pending.className = "mint-bot__msg mint-bot__msg--bot mint-bot__pending";
      pending.setAttribute("aria-label", "Đang trả lời");
      for (let i = 0; i < 3; i += 1) pending.append(document.createElement("span"));
      botLog.append(pending);
      scrollBotLogToEnd();
    }, 3000);
    const answer = await askBot(question);
    window.clearTimeout(pendingTimer);
    if (pending) pending.remove();
    addMessage(answer, "bot");
    botInput.focus({ preventScroll: true });
    if (typeof followMintBotViewport === "function") followMintBotViewport();
  });
}

bootBot();
