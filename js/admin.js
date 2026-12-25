(() => {
  const ACTIVITY_DIR = "data/ảnh hoạt động";
  const NEWS_JSON_PATH = "data/thông báo/thông báo.json";
  const LETTER_DIR = "data/giới thiệu";
  const LETTER_ACTIVE_PATH = `${LETTER_DIR}/_active.txt`;
  const LETTER_FILES = {
    about: `${LETTER_DIR}/về chúng tôi.txt`,
    message: `${LETTER_DIR}/thông điệp.txt`,
  };
  const SCHEDULE_CSV_PATH = "data/lịch học/lịch học.csv";
  const BOT_PROMPT_PATH = "data/prompt min bot.txt";
  const SCHEDULE_DEFAULT_HEADERS = [
    "Thứ hai",
    "Thứ ba",
    "Thứ tư",
    "Thứ năm",
    "Thứ sáu",
    "Thứ bảy & CN",
  ];
  const SCHEDULE_DEFAULT_TEACHER = "Ms.Thủy Tiên";
  const MAX_EDGE = 1024;
  const VIDEO_MAX_BYTES = 10 * 1024 * 1024;
  const WEBP_QUALITY = 0.82;
  const IMAGE_ACCEPT = /\.(jpe?g|png|gif|webp)$/i;
  /** MIME ảnh nhận (iPhone camera hay trả type, đuôi có thể lạ). */
  const IMAGE_MIME = /^(image\/jpeg|image\/png|image\/gif|image\/webp)$/i;

  function isAcceptableImageFile(file) {
    if (!file) return false;
    if (IMAGE_ACCEPT.test(file.name || "")) return true;
    if (IMAGE_MIME.test(file.type || "")) return true;
    return false;
  }

  function isHeicLike(file) {
    if (!file) return false;
    const name = String(file.name || "");
    const type = String(file.type || "").toLowerCase();
    return /\.hei[cf]/i.test(name) || type === "image/heic" || type === "image/heif";
  }

  function adminHostLogins() {
    const raw = cfg().adminGithubLogin || cfg().owner || "linhhvd";
    const list = Array.isArray(raw) ? raw : String(raw).split(/[\s,]+/);
    return list.map((s) => String(s).trim().toLowerCase()).filter(Boolean);
  }

  function isAdminHostLogin(login) {
    return adminHostLogins().includes(String(login || "").toLowerCase());
  }

  const DEFAULT_GEMINI_MODEL = "gemini-3.1-flash-lite";
  const DEFAULT_GEMINI_MODEL_2 = "gemini-3.5-flash-lite";

  function geminiModelNameOk(text) {
    return /^gemini-[a-z0-9][a-z0-9._-]{0,79}$/i.test(text);
  }

  function normalizeBotModel(raw) {
    const text = String(raw || "").trim();
    if (!text) return DEFAULT_GEMINI_MODEL;
    if (!geminiModelNameOk(text)) return "";
    return text;
  }

  function optionalBotModel(raw) {
    const text = String(raw || "").trim();
    if (!text) return "";
    if (!geminiModelNameOk(text)) return "";
    return text;
  }

  /** Chỉ các username này thấy và lưu «Quản lý bot». */
  function botAdminLogins() {
    const raw = cfg().adminBotLogin || "linhhvd";
    const list = Array.isArray(raw) ? raw : String(raw).split(/[\s,]+/);
    return list.map((s) => String(s).trim().toLowerCase()).filter(Boolean);
  }

  function canManageBot(session) {
    return Boolean(session && session.canWrite && botAdminLogins().includes(String(session.login || "").toLowerCase()));
  }

  function adminWhoText(session) {
    if (!session || !session.login) return "";
    const login = session.login;
    if (session.canWrite) return `Admin · ${login}`;
    if (session.denyReason === "repo") return `Đã vào · ${login} (không có quyền ghi repo)`;
    if (session.denyReason === "host") {
      return `Đã vào · ${login} (không có quyền lưu)`;
    }
    return `Đã vào · ${login} (không có quyền ghi)`;
  }

  function humanAdminError(error) {
    const msg = String((error && error.message) || "");
    const status = error && error.status;
    if (status === 401 || /api_401/.test(msg)) return "Phiên hết hạn — đăng nhập lại.";
    if (status === 403 || /api_403/.test(msg)) {
      if (/not_bot_admin/i.test(msg)) return "Tài khoản này không quản lý được bot.";
      if (/not_admin/i.test(msg)) return "Tài khoản này không được lưu lên host.";
      return "Không có quyền ghi (403).";
    }
    if (/fast.?forward/i.test(msg)) return "GitHub bận cập nhật nhánh — thử lại lần nữa (chọn lại ảnh).";
    return msg || "Thao tác thất bại.";
  }
  /** Mọi chờ cập nhật: 5 giây một lần, trần 180s. */
  const POLL_MS = 5 * 1000;
  const PAGES_POLL_TIMEOUT_MS = 180 * 1000;
  const DRAFT_POLL_TIMEOUT_MS = PAGES_POLL_TIMEOUT_MS;
  const DRAFT_TIMEOUT_TEXT =
    "Timeout 180s. Trang nháp chưa thấy cập nhật. Refresh và kiểm tra lại nội dung.";
  /** Section (đỉnh band) cần về sau F5 đóng overlay. */
  const AFTER_RELOAD_KEY = "mint.admin.scrollTo";
  /** Pixel cũ — không còn dùng. Gỡ nếu phiên trước còn lưu. */
  const SCROLL_Y_KEY = "mint.admin.scrollY";
  /** «Hoàn thành» không có việc: hiện (1s)(2s)(3s) rồi đóng. Có việc thì đếm tiếp tới khi xong. */
  const BUSY_DONE_HOLD_MS = 3000;
  const STEP_PREP = "Chuẩn bị";
  const STEP_SEND = "Chuyển yêu cầu lên host";
  const STEP_WAIT = "Chờ cập nhật";
  const STEP_DONE = "Hoàn thành";
  /** Tin, lịch, bot, và ảnh hoạt động lúc còn đọc dữ liệu cũ: có bước Chuẩn bị và chờ KV. */
  const BUSY_STEPS = [STEP_PREP, STEP_SEND, STEP_WAIT, STEP_DONE];
  /** Ảnh hoạt động: Chuẩn bị rồi ghi R2. Không chờ nháp. */
  const BUSY_STEPS_PREP = [STEP_PREP, STEP_SEND, STEP_DONE];
  /** Ghi KV, không Chuẩn bị: hero màu, giới thiệu. Chờ tới khi nháp khớp. */
  const BUSY_STEPS_SEND = [STEP_SEND, STEP_WAIT, STEP_DONE];
  /** Chỉ ghi R2: bài viết, ảnh hero đã nén. Không chờ nháp. */
  const BUSY_STEPS_COMMIT = [STEP_SEND, STEP_DONE];
  const NEWS_BUSY_STEPS = BUSY_STEPS;
  const SCHEDULE_BUSY_STEPS = BUSY_STEPS;
  const LETTER_BUSY_STEPS = BUSY_STEPS;
  const BOT_PROMPT_BUSY_STEPS = BUSY_STEPS;
  /** Nút bar section: luôn "Admin"; aria-label phân biệt mục. (Chỉnh bởi Grok Bot (Coder) — 15/12/2026) */
  function adminBarManageLabel() {
    return "Admin";
  }

  /**
   * Nhãn "Có thay đổi chưa xuất bản", canh trái, một dòng, trước nút Admin.
   * Lấy từ cùng dữ liệu bật nút Xuất bản (MintPublish.changedSections).
   * (Chỉnh bởi Grok Bot (Coder) — 14/12/2026, bảo trì chạy tay)
   */
  function syncPendingLabel(bar, sectionId, visible) {
    const actions = bar.querySelector(".admin__actions");
    if (!actions || !sectionId) return;
    let label = actions.querySelector("[data-admin-pending]");
    if (!label) {
      label = document.createElement("span");
      label.className = "admin__pending";
      label.setAttribute("data-admin-pending", sectionId);
      label.hidden = true;
      label.textContent = "Có thay đổi chưa xuất bản";
      actions.insertBefore(label, actions.firstChild);
    }
    const publish = window.MintPublish;
    const changed = publish && typeof publish.changedSections === "function" ? publish.changedSections() : [];
    label.hidden = !(visible && changed.includes(sectionId));
  }

  function syncSectionAdminBar(bar, session, manageSelector, allow, sectionId) {
    if (!bar) return;
    const canWrite = Boolean(session && session.canWrite);
    const loggedIn = Boolean(session && session.accessToken);
    const shown = allow !== false && loggedIn;
    bar.dataset.state = shown ? (canWrite ? "admin" : "readonly") : "guest";
    const manageBtn = bar.querySelector(manageSelector);
    const who = bar.querySelector(".admin__who");
    if (who) {
      who.hidden = true;
      who.textContent = "";
    }
    if (manageBtn) {
      manageBtn.hidden = !shown || anyAdminOverlayOpen();
      manageBtn.disabled = !canWrite || !shown || busy;
      manageBtn.textContent = adminBarManageLabel(session);
    }
    syncPendingLabel(bar, sectionId, shown && canWrite && Boolean(manageBtn) && !manageBtn.hidden);
  }

  const cfg = () => window.MINT_ADMIN_CONFIG || {};
  /** Chỉ CF (KV/R2) — git `data/` đã gỡ. */
  function useCfData() {
    return true;
  }

  function dataApiBase() {
    return String(
      cfg().dataApiBase || "https://mint-yoga-coffee.linh-hvd.workers.dev/api"
    ).replace(/\/$/, "");
  }

  /** GET xác nhận sau Lưu phải thấy nháp. Không gửi token thì Worker trả bản khách, poll không bao giờ thấy chữ mới. */
  function adminDraftHeaders() {
    const session = readSession();
    if (!session || !session.accessToken) return {};
    return { Authorization: `Bearer ${session.accessToken}` };
  }

  async function adminApi(path, { token, method = "GET", body, rawText = false, contentType } = {}) {
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    let payload;
    if (method !== "GET" && method !== "DELETE") {
      if (rawText) {
        headers["Content-Type"] = contentType || "text/plain; charset=utf-8";
        payload = body == null ? "" : String(body);
      } else {
        headers["Content-Type"] = "application/json; charset=utf-8";
        payload = JSON.stringify(body ?? {});
      }
    }
    const res = await fetch(`${dataApiBase()}${path.startsWith("/") ? path : `/${path}`}`, {
      method,
      headers,
      body: payload,
      cache: "no-store",
    });
    if (!res.ok) {
      let detail = "";
      try {
        detail = await res.text();
      } catch (error) {
        /* ignore */
      }
      const err = new Error(`api_${res.status}${detail ? `: ${detail.slice(0, 180)}` : ""}`);
      err.status = res.status;
      throw err;
    }
    const ct = res.headers.get("Content-Type") || "";
    if (ct.includes("application/json")) return res.json();
    return res.text();
  }

  async function putMediaOnce(path, bytes, contentType, token) {
    const type = contentType || "application/octet-stream";
    const headers = { "Content-Type": type };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`${dataApiBase()}${path.startsWith("/") ? path : `/${path}`}`, {
      method: "PUT",
      headers,
      body: bytes,
      cache: "no-store",
    });
    if (res.ok) return;
    let detail = "";
    try {
      detail = await res.text();
    } catch (error) {
      /* ignore */
    }
    if (res.status === 400 && /missing_contentBase64/.test(detail)) {
      /* Worker chưa deploy bản nhận nhị phân. */
      await adminApi(path, {
        method: "PUT",
        token,
        body: { contentBase64: bytesToBase64(bytes), contentType: type },
      });
      return;
    }
    const err = new Error(`api_${res.status}${detail ? `: ${detail.slice(0, 180)}` : ""}`);
    err.status = res.status;
    throw err;
  }

  /** PUT ảnh nhị phân lên R2; mạng rớt / 5xx thì thử lại. */
  async function putMediaBytes(path, bytes, contentType, token) {
    const attempts = 3;
    let lastError = null;
    for (let attempt = 1; attempt <= attempts; attempt += 1) {
      try {
        await putMediaOnce(path, bytes, contentType, token);
        return;
      } catch (error) {
        lastError = error;
        const status = error && error.status;
        if (status && status < 500 && status !== 408 && status !== 429) throw error;
        if (attempt < attempts) await sleep(800 * attempt);
      }
    }
    throw lastError || new Error("upload_failed");
  }

  function base64ToUtf8(b64) {
    const bin = atob(String(b64 || "").replace(/\s/g, ""));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  function photoRel(relPath) {
    const prefix = `${ACTIVITY_DIR}/`;
    if (!String(relPath || "").startsWith(prefix)) return null;
    return String(relPath).slice(prefix.length);
  }
  let manageOpen = false;
  let newsManageOpen = false;
  let essayManageOpen = false;
  let scheduleManageOpen = false;
  let letterManageOpen = false;
  let homeManageOpen = false;
  let botPromptManageOpen = false;
  let busy = false;
  const appearanceBaseline = { logo: "white", nav: "white", slogan: "white" };
  const appearanceDraft = { logo: "white", nav: "white", slogan: "white" };
  /** Ảnh hero chọn nhưng chưa Lưu, theo hướng màn hình. */
  const heroPending = { landscape: null, portrait: null };
  /** Chọn lại cùng hướng — bỏ kết quả encode cũ nếu đã lỗi thời. */
  const heroStageToken = { landscape: 0, portrait: 0 };
  /** Nút Ảnh ngang / Ảnh dọc vừa bấm, trước khi hộp chọn file trả về. */
  let heroPickSlot = "landscape";
  /** @type {Set<string>} keys `${year}/${name}` */
  let selected = new Set();
  /** @type {Set<string>} id thông báo */
  let newsSelected = new Set();
  /** @type {Array<object>} bản làm việc của thông báo.json (items) */
  let newsItems = [];
  /** id số kế tiếp khi thêm tin — tăng mãi, không tái dùng. */
  let newsNextId = 1;
  /** null = list; số = sửa item; -1 = thêm mới */
  let newsEditIndex = null;
  /** Snapshot form tin lúc mở editor — dirty confirm (Phần D). */
  let newsEditorBaseline = "";
  /** @type {{headers:string[], classes:Array<{label:string, cells:string[]}>, notes:Array<{label:string, value:string}>}|null} */
  let scheduleData = null;
  /** Snapshot giá trị form lúc tải/lưu — Lưu chỉ bật khi khác (dirty). Chỉnh bởi Grok Bot (Coder) — 25/11/2026 10:57, GMT+7. */
  let scheduleBaseline = "";
  /** @type {{about:string, message:string}} */
  let letterTexts = { about: "", message: "" };
  /** @type {{about:string, message:string}} */
  let letterBaselines = { about: "", message: "" };
  /** `about` = về chúng tôi.txt; `message` = thông điệp.txt — cũng là mục menu đang hiện. */
  let letterKind = "about";
  /** Kind đang publish trên trang (đọc từ `_active.txt`; thiếu → about). */
  let letterActiveBaseline = "about";
  /** Cờ ảnh ô thư. Chưa lưu: nền tắt, portrait bật. Tick bật chỉ khi có file hoặc ảnh vừa chọn. */
  let letterMedia = { background: false, portrait: true, ink: "white", edge: "blur" };
  let letterMediaBaseline = { background: false, portrait: true, ink: "white", edge: "blur" };
  /** File nháp đã HEAD được. Bỏ tick không xóa cờ này. */
  const letterMediaFileReady = { background: false, portrait: false };
  /** WebP đã nén lúc chọn, chưa Lưu. */
  const letterMediaPending = { background: null, portrait: null };
  const letterMediaStage = { background: 0, portrait: 0 };
  let letterEncodeBusy = 0;
  let letterPickSlot = "background";
  /** Ảnh nền thư: cạnh dài ≤1024. Portrait: cạnh dài ≤521. Cả hai chỉ nhận ảnh dọc. */
  const LETTER_BG_EDGE = 1024;
  const LETTER_PORTRAIT_EDGE = 521;
  let botPromptText = "";
  let botPromptBaseline = "";
  let botModelName = DEFAULT_GEMINI_MODEL;
  let botModelBaseline = DEFAULT_GEMINI_MODEL;
  let botModel2Name = DEFAULT_GEMINI_MODEL_2;
  let botModel2Baseline = DEFAULT_GEMINI_MODEL_2;
  let activeBusySteps = BUSY_STEPS;
  let busyTitleText = "Cập nhật trang nháp";
  /** Mục đang chạy trong busy modal (−1 = tắt). */
  let busyStepIndex = -1;
  let busyDotCount = 1;
  /** Giây đang hiện trên «Hoàn thành». 0 = chưa vào bước. */
  let busyDoneSec = 0;
  /** Mốc bắt đầu đếm thuận. */
  let busyDoneStartedAt = 0;
  /** @type {ReturnType<typeof setInterval>|null} */
  let busyDotTimer = null;
  /** @type {ReturnType<typeof setTimeout>|null} */
  let busyDoneTimer = null;
  /** Hàng đợi ghi Git — tránh 2 commit song song (iPhone hay double-fire). */
  let gitWriteTail = Promise.resolve();
  /** Khóa scroll trang khi overlay admin mở (giống overlay ảnh). */
  let adminScrollLocked = false;

  function withGitWrite(task) {
    const run = gitWriteTail.then(task, task);
    gitWriteTail = run.then(
      () => undefined,
      () => undefined
    );
    return run;
  }

  function stopBusyDots() {
    if (busyDotTimer) {
      clearInterval(busyDotTimer);
      busyDotTimer = null;
    }
  }

  function stopBusyDoneCount() {
    if (busyDoneTimer) {
      clearTimeout(busyDoneTimer);
      busyDoneTimer = null;
    }
  }

  /** (1s) rồi mỗi giây +1. Không tự đóng. */
  function startBusyDoneCount() {
    stopBusyDoneCount();
    busyDoneStartedAt = Date.now();
    busyDoneSec = 1;
    const arm = () => {
      busyDoneTimer = setTimeout(() => {
        busyDoneSec += 1;
        paintBusySteps();
        arm();
      }, 1000);
    };
    arm();
  }

  /** Không có việc: giữ đủ 3 giây, số cuối là 3, rồi trả về. */
  function holdBusyDoneIdle() {
    if (!busyDoneStartedAt) startBusyDoneCount();
    const left = busyDoneStartedAt + BUSY_DONE_HOLD_MS - 50 - Date.now();
    return sleep(Math.max(0, left)).then(() => {
      stopBusyDoneCount();
      busyDoneSec = 3;
      paintBusySteps();
    });
  }

  /* Bước bị lỗi: -1 khi không có lỗi. (Chỉnh bởi Grok Bot (Coder) — 16/12/2026, busy thống nhất) */
  let busyErrorIndex = -1;

  /* Một kiểu danh sách bước cho mọi khung busy: luôn là <ul>, đầu mỗi bước chỉ một trong ba dấu:
     • đen chưa làm hoặc đang làm, ✓ xanh đã xong, ✕ đỏ lỗi. Bước đang làm: chữ đen đậm,
     sau chữ là dấu chấm chạy . .. ... trong ô rộng cố định. (Chỉnh bởi Grok Bot (Coder) — 16/12/2026, ba trạng thái bước) */
  function paintBusySteps() {
    const stepsEl = document.querySelector("[data-admin-busy-steps]");
    if (!stepsEl) return;
    setBusyStepsBullets(true);
    while (stepsEl.children.length > activeBusySteps.length) {
      stepsEl.lastElementChild.remove();
    }
    activeBusySteps.forEach((label, i) => {
      let li = stepsEl.children[i];
      if (!li) {
        li = document.createElement("li");
        stepsEl.append(li);
      }
      li.replaceChildren();
      const mark = document.createElement("span");
      mark.className = "admin-busy__mark";
      mark.setAttribute("aria-hidden", "true");
      const text = document.createElement("span");
      text.className = "admin-busy__step-text";
      text.textContent = label;
      /* Chỉ một bước: không dấu đầu dòng, chữ thường; đang chạy vẫn có dấu chấm chạy.
         Xong thì chữ xanh, lỗi thì chữ đỏ, vẫn không dấu. (Chỉnh bởi Grok Bot (Coder) — 16/12/2026, một bước không bullet) */
      const single = activeBusySteps.length === 1;
      if (single) li.append(text);
      else li.append(mark, text);
      if (i === busyErrorIndex) {
        li.className = "is-error";
        mark.classList.add("admin-busy__error");
        mark.textContent = "✕";
      } else if (i < busyStepIndex) {
        li.className = "is-done";
        mark.classList.add("admin-busy__tick");
        mark.textContent = "✓";
      } else if (i === busyStepIndex) {
        li.className = "is-active";
        if (!single) {
          mark.classList.add("admin-busy__bullet");
          mark.textContent = "•";
        }
        if (activeBusySteps[i] === "Hoàn thành" && busyDoneSec > 0) {
          text.append(document.createTextNode(` (${busyDoneSec}s)`));
        } else {
          const dots = document.createElement("span");
          dots.className = "admin-busy__run-dots";
          dots.setAttribute("aria-hidden", "true");
          for (let d = 1; d <= 3; d += 1) {
            const dot = document.createElement("span");
            dot.textContent = ".";
            if (d > busyDotCount) dot.className = "is-off";
            dots.append(dot);
          }
          text.append(dots);
        }
      } else {
        li.className = "is-pending";
        mark.classList.add("admin-busy__bullet");
        mark.textContent = "•";
      }
      li.classList.toggle("is-single", single);
    });
  }

  /** stepIndex 0…4; `detail` bỏ — không còn dòng chú thích dưới. */
  function setBusyProgress(stepIndex) {
    const modal = document.querySelector("[data-admin-busy]");
    const title = document.querySelector("[data-admin-busy-title]");
    if (!modal) return;
    restoreBusyChrome();
    modal.hidden = false;
    placeAdminShell();
    if (title) title.textContent = busyTitleText;
    const next = Math.max(0, Math.min(Number(stepIndex) || 0, activeBusySteps.length - 1));
    if (next !== busyStepIndex) {
      busyStepIndex = next;
      busyDotCount = 1;
      stopBusyDots();
      stopBusyDoneCount();
      if (activeBusySteps[next] === "Hoàn thành") {
        startBusyDoneCount();
      } else {
        busyDotTimer = setInterval(() => {
          busyDotCount = (busyDotCount % 3) + 1;
          paintBusySteps();
        }, 450);
      }
    }
    paintBusySteps();
  }

  /** Trả modal về busy 5 bước. Gọi khi modal đang ẩn, hoặc ngay trước khi vẽ 5 bước. */
  function restoreBusyChrome() {
    const modal = document.querySelector("[data-admin-busy]");
    const steps = document.querySelector("[data-admin-busy-steps]");
    const title = document.querySelector("[data-admin-busy-title]");
    if (modal) modal.classList.remove("admin-busy--encode");
    removeBusySummary();
    removeBusyPrompt();
    if (steps) steps.hidden = false;
    if (title) {
      title.textContent = busyTitleText;
      title.classList.remove("is-error", "is-attention");
    }
  }

  function hideBusyModal() {
    stopBusyDots();
    stopBusyDoneCount();
    busyStepIndex = -1;
    busyErrorIndex = -1;
    busyDotCount = 1;
    busyDoneSec = 0;
    busyDoneStartedAt = 0;
    busyTitleText = "Cập nhật trang nháp";
    activeBusySteps = BUSY_STEPS;
    setBusyStepsBullets(false);
    const modal = document.querySelector("[data-admin-busy]");
    if (modal) modal.hidden = true;
    restoreBusyChrome();
  }

  /**
   * Nén 1 ảnh (hero, giới thiệu, bài viết): cùng lớp phủ busy,
   * chỉ một dòng giữa màn. Không đi vào 5 bước. Không đụng scrollTop.
   */
  async function runImageEncode(task) {
    if (busy) return task();
    setBusy(true);
    const modal = document.querySelector("[data-admin-busy]");
    const title = document.querySelector("[data-admin-busy-title]");
    const steps = document.querySelector("[data-admin-busy-steps]");
    stopBusyDots();
    if (title) title.textContent = "Đang xử lý ảnh…";
    if (steps) steps.hidden = true;
    if (modal) {
      modal.classList.add("admin-busy--encode");
      modal.hidden = false;
      placeAdminShell();
    }
    await new Promise((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(resolve));
    });
    try {
      return await task();
    } finally {
      setBusy(false);
    }
  }

  /** Khóa overlay tới khi poll Pages xong (hoặc lỗi). */
  function setBusy(on) {
    busy = Boolean(on);
    document.documentElement.classList.toggle("is-admin-busy", busy);
    const overlay = document.querySelector("[data-admin-overlay]");
    if (overlay) overlay.setAttribute("aria-busy", busy ? "true" : "false");
    const newsOverlay = document.querySelector("[data-notices-admin-overlay]");
    if (newsOverlay) newsOverlay.setAttribute("aria-busy", busy ? "true" : "false");
    const scheduleOverlay = document.querySelector("[data-schedule-admin-overlay]");
    if (scheduleOverlay) scheduleOverlay.setAttribute("aria-busy", busy ? "true" : "false");
    const letterOverlay = document.querySelector("[data-intro-admin-overlay]");
    if (letterOverlay) letterOverlay.setAttribute("aria-busy", busy ? "true" : "false");
    const essayOverlay = document.querySelector("[data-articles-admin-overlay]");
    if (essayOverlay) essayOverlay.setAttribute("aria-busy", busy ? "true" : "false");
    const homeOverlayBusy = document.querySelector("[data-hero-admin-overlay]");
    if (homeOverlayBusy) homeOverlayBusy.setAttribute("aria-busy", busy ? "true" : "false");
    const botOverlayBusy = document.querySelector("[data-bot-admin-overlay]");
    if (botOverlayBusy) botOverlayBusy.setAttribute("aria-busy", busy ? "true" : "false");
    document
      .querySelectorAll(
        "[data-admin-close], [data-notices-admin-close], [data-schedule-admin-close], [data-intro-admin-close], [data-articles-admin-close], [data-hero-admin-close], [data-bot-admin-close]"
      )
      .forEach((el) => {
        el.disabled = busy;
      });
    document.querySelectorAll("[data-admin-file]").forEach((el) => {
      el.disabled = busy;
    });
    document
      .querySelectorAll(
        "[data-admin-library-btn], [data-admin-delete-selected], [data-notices-admin-add], [data-notices-admin-edit-selected], [data-notices-admin-delete], [data-notices-admin-save], [data-notices-admin-edit], [data-schedule-admin-save], [data-intro-admin-save], [data-intro-admin-pick], [data-articles-admin-add], [data-articles-admin-edit-selected], [data-articles-admin-delete], [data-articles-admin-add-text], [data-articles-admin-add-img], [data-articles-admin-save], [data-hero-admin-manage], [data-hero-admin-pick], [data-hero-admin-save], [data-bot-admin-save]"
      )
      .forEach((el) => {
        el.disabled = busy;
      });
    document.querySelectorAll("[data-admin-thumb] input[type=checkbox]").forEach((el) => {
      el.disabled = busy;
    });
    document.querySelectorAll("[data-notices-admin-row] input[type=checkbox]").forEach((el) => {
      el.disabled = busy;
    });
    document.querySelectorAll("[data-articles-admin-row] input[type=checkbox]").forEach((el) => {
      el.disabled = busy;
    });
    document
      .querySelectorAll("[data-schedule-admin-form] input, [data-schedule-admin-form] select")
      .forEach((el) => {
        el.disabled = busy;
      });
    document
      .querySelectorAll("[data-intro-admin-form] input, [data-intro-admin-form] textarea")
      .forEach((el) => {
        el.disabled = busy;
      });
    document
      .querySelectorAll("[data-bot-admin-form] textarea")
      .forEach((el) => {
        el.disabled = busy;
      });
    document
      .querySelectorAll(
        "[data-notices-admin-form] input, [data-notices-admin-form] textarea, [data-hero-admin-form] input, .articles-admin-form input, .articles-admin-form textarea, .articles-admin-form button"
      )
      .forEach((el) => {
        el.disabled = busy;
      });
    if (!busy) {
      hideBusyModal();
      /* Nút Quản lý bị khóa lúc đóng popup (busy còn bật). Vẽ lại cho hết mờ. */
      updateChrome(readSession());
    }
    updateNewsListActions();
    if (window.MintEssayAdmin && window.MintEssayAdmin.updateListActions) {
      window.MintEssayAdmin.updateListActions();
    }
    updateScheduleSaveState();
    updateLetterSaveState();
    updateBotPromptSaveState();
  }

  /** Mở busy ở bước đầu của `steps`. Không có bước «Kiểm tra». */
  async function beginBusyCheck(steps) {
    const list = Array.isArray(steps) && steps.length ? steps : BUSY_STEPS;
    activeBusySteps = list.slice();
    setBusy(true);
    busyStepIndex = -1;
    busyErrorIndex = -1;
    setBusyProgress(0);
    await new Promise((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(resolve));
    });
    return busy;
  }

  function failBusyCheck() {
    setBusy(false);
  }

  function passBusyCheck() {
    showBusyLabel(STEP_PREP);
  }

  function markBusySend() {
    showBusyLabel(STEP_SEND);
  }

  function markBusyWait() {
    if (!showBusyLabel(STEP_WAIT)) setBusyProgress(busyPagesStep());
  }

  function markBusyDone() {
    setBusyProgress(busyDoneStep());
  }

  /** Đổi danh sách bước giữa <ol> số và <ul> gạch đầu dòng. */
  function setBusyStepsBullets(bullets) {
    const steps = document.querySelector("[data-admin-busy-steps]");
    if (!steps) return;
    const want = bullets ? "UL" : "OL";
    if (steps.tagName === want) return;
    const next = document.createElement(bullets ? "ul" : "ol");
    for (const attr of Array.from(steps.attributes)) next.setAttribute(attr.name, attr.value);
    while (steps.firstChild) next.append(steps.firstChild);
    steps.replaceWith(next);
  }

  /** Busy riêng: danh sách bước do người gọi đưa, không dùng 5 bước Lưu/Xóa. */
  async function beginBusySteps(steps, title, opts) {
    const list = (Array.isArray(steps) ? steps : []).map((step) => String(step || "").trim()).filter(Boolean);
    activeBusySteps = list.length ? list : ["Đang xuất bản"];
    busyTitleText = title || "Cập nhật trang xuất bản";
    /* opts.bullets: danh sách bước gạch đầu dòng, chỉ Bảo trì dùng. (Chỉnh bởi Grok Bot (Coder) — 15/12/2026) */
    setBusyStepsBullets(Boolean(opts && opts.bullets));
    setBusy(true);
    busyStepIndex = -1;
    busyErrorIndex = -1;
    setBusyProgress(0);
    await new Promise((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(resolve));
    });
  }

  function setBusyStep(index) {
    setBusyProgress(index);
  }

  /** Đánh dấu bước đang chạy là lỗi ✕. Danh sách bước vẫn hiện khi có kết quả lỗi. */
  function markBusyStepError() {
    if (busyStepIndex < 0) return;
    busyErrorIndex = busyStepIndex;
    stopBusyDots();
    paintBusySteps();
  }

  /** Origin site trên Pages (project site). */
  function pagesBaseUrl() {
    const fromCfg = String(cfg().pagesBase || "").replace(/\/$/, "");
    if (fromCfg) return fromCfg;
    if (typeof location !== "undefined" && /\.github\.io$/i.test(location.hostname)) {
      const seg = location.pathname.split("/").filter(Boolean)[0];
      return seg ? `${location.origin}/${seg}` : location.origin;
    }
    return "https://mint-yoga-coffee.linh-hvd.workers.dev";
  }

  function mediaPublicUrl(year, name) {
    if (useCfData()) {
      if (window.MintDataApi && typeof window.MintDataApi.mediaPhotoUrl === "function") {
        return window.MintDataApi.mediaPhotoUrl(year, name);
      }
      return `${dataApiBase()}/media/photo/${encodeURIComponent(year)}/${encodeURIComponent(name)}`;
    }
    const rel = `${ACTIVITY_DIR}/${year}/${name}`
      .split("/")
      .map((p) => encodeURIComponent(p))
      .join("/");
    return `${pagesBaseUrl()}/${rel}`;
  }

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  /**
   * Chờ Pages phục vụ (hoặc ngừng phục vụ) file công khai.
   * expectOk=true: upload; false: remove (chờ 404). Không F5 — đóng busy modal khi xong.
   */
  function busyPagesStep() {
    const wait = activeBusySteps.indexOf(STEP_WAIT);
    if (wait >= 0) return wait;
    return Math.max(0, activeBusySteps.length - 2);
  }

  function busyDoneStep() {
    const done = activeBusySteps.indexOf(STEP_DONE);
    if (done >= 0) return done;
    return Math.max(0, activeBusySteps.length - 1);
  }

  function showBusyLabel(label) {
    const index = activeBusySteps.indexOf(label);
    if (index < 0) return false;
    setBusyProgress(index);
    return true;
  }

  function appearanceApiUnavailableError() {
    const err = new Error(
      "Worker chưa có API giao diện (/api/site/appearance). Xem docs/cf-pages-host.md."
    );
    err.status = 404;
    return err;
  }

  function appearanceSaveErrorMessage(error) {
    const status = error && error.status;
    const raw = String((error && error.message) || "");
    if (status === 404 || /not_found.*site\/appearance/i.test(raw) || /api_404/.test(raw)) {
      return appearanceApiUnavailableError().message;
    }
    return raw || "Không lưu được giao diện.";
  }

  /**
   * KV: chờ GET nháp khớp nội dung vừa lưu. HTTP 200 chưa đủ — khóa nháp chưa hiện thì Worker trả bản đã xuất bản.
   * Trần 180s.
   */
  async function waitDraftKvMatch(checks, label) {
    const list = (Array.isArray(checks) ? checks : []).filter((item) => item && item.url);
    if (!list.length) return true;
    markBusyWait();
    const start = Date.now();
    let n = 0;
    while (Date.now() - start < DRAFT_POLL_TIMEOUT_MS) {
      n += 1;
      const sec = Math.round((Date.now() - start) / 1000);
      setStatus(`${label || "Chờ cập nhật"}… (${sec}s, lần ${n})`);
      let ready = true;
      for (const item of list) {
        const text = await fetchPagesText(item.url);
        if (text == null) {
          ready = false;
          break;
        }
        const ok = typeof item.match === "function" ? item.match(text) : text === item.next;
        if (!ok) {
          ready = false;
          break;
        }
      }
      if (ready) return true;
      await sleep(POLL_MS);
    }
    setStatus(DRAFT_TIMEOUT_TEXT, true);
    return false;
  }

  function appearanceDraftMatches(text, expect) {
    try {
      const got = normalizeAppearance(JSON.parse(text));
      const want = normalizeAppearance(expect);
      return got.logo === want.logo && got.nav === want.nav && got.slogan === want.slogan;
    } catch (error) {
      return false;
    }
  }

  function introMediaDraftMatches(text, expect) {
    try {
      const got = JSON.parse(text);
      return (
        Boolean(got && got.background) === Boolean(expect.background) &&
        Boolean(got && got.portrait) === Boolean(expect.portrait) &&
        letterInkValue(got && got.ink) === letterInkValue(expect.ink) &&
        letterEdgeValue(got && got.edge) === letterEdgeValue(expect.edge)
      );
    } catch (error) {
      return false;
    }
  }

  function introMediaPublicUrl() {
    return `${dataApiBase()}/intro/media`;
  }

  /** KV giao diện: chờ JSON nháp khớp bản vừa lưu. 404 API thì dừng ngay. */
  async function confirmCfKvReady(url, expect) {
    markBusyWait();
    const start = Date.now();
    while (Date.now() - start < DRAFT_POLL_TIMEOUT_MS) {
      try {
        const res = await fetch(`${url}${url.includes("?") ? "&" : "?"}t=${Date.now()}`, {
          method: "GET",
          cache: "no-store",
          headers: adminDraftHeaders(),
        });
        if (res.status === 404) throw appearanceApiUnavailableError();
        if (res.ok && appearanceDraftMatches(await res.text(), expect)) return true;
      } catch (error) {
        if (error && error.status === 404) throw error;
      }
      await sleep(POLL_MS);
    }
    throw new Error(DRAFT_TIMEOUT_TEXT);
  }

  function pathPublicUrl(path) {
    const rel = String(path || "")
      .split("/")
      .filter(Boolean)
      .map((p) => encodeURIComponent(p))
      .join("/");
    return `${pagesBaseUrl()}/${rel}`;
  }

  function newsPublicUrl() {
    if (useCfData()) return `${dataApiBase()}/news`;
    return pathPublicUrl(NEWS_JSON_PATH);
  }

  function schedulePublicUrl() {
    if (useCfData()) return `${dataApiBase()}/schedule`;
    return pathPublicUrl(SCHEDULE_CSV_PATH);
  }

  function botPromptPublicUrl() {
    if (useCfData()) return `${dataApiBase()}/bot/prompt`;
    return pathPublicUrl(BOT_PROMPT_PATH);
  }

  async function fetchPagesText(url) {
    try {
      const res = await fetch(`${url}?t=${Date.now()}`, {
        method: "GET",
        cache: "no-store",
        headers: adminDraftHeaders(),
      });
      if (res.ok) return await res.text();
    } catch (error) {
      /* thử lại sau */
    }
    return null;
  }


  function storageKey() {
    return cfg().storageKey || "mint.admin.github";
  }

  function readSession() {
    try {
      const raw = sessionStorage.getItem(storageKey());
      if (!raw) return null;
      const data = JSON.parse(raw);
      if (!data || !data.accessToken) return null;
      return data;
    } catch (error) {
      return null;
    }
  }

  function writeSession(data) {
    sessionStorage.setItem(storageKey(), JSON.stringify(data));
  }

  function clearSession() {
    sessionStorage.removeItem(storageKey());
    sessionStorage.removeItem(`${storageKey()}.oauth_state`);
  }

  /** Lỗi người dùng thấy bằng alert. Dòng status trong overlay đã bỏ. Tiến trình nằm ở busy. */
  function setStatus(text, isError) {
    if (!isError || !text) return;
    window.alert(text);
  }

  function anyAdminOverlayOpen() {
    return (
      manageOpen ||
      newsManageOpen ||
      scheduleManageOpen ||
      letterManageOpen ||
      homeManageOpen ||
      essayManageOpen ||
      botPromptManageOpen
    );
  }

  /* Dòng đỏ nhỏ dưới logo header khi đã đăng nhập: "1280 \u00d7 800 (Rộng)". Ẩn khi đăng xuất.
     Số đo là my-safe: viewport trình duyệt, ngang và có tai thỏ thì trừ safe trái/phải. Không đụng bố cục vì đặt tuyệt đối.
     (Chỉnh bởi Grok Bot (Coder) — 15/12/2026) */
  let viewportBadgeBound = false;
  function viewportBadge() {
    let el = document.querySelector("[data-viewport-badge]");
    if (el) return el;
    const brand = document.querySelector(".site-header .brand");
    if (!brand) return null;
    el = document.createElement("span");
    el.className = "viewport-badge";
    el.setAttribute("data-viewport-badge", "1");
    el.setAttribute("aria-hidden", "true");
    el.hidden = true;
    brand.append(el);
    return el;
  }
  function refreshViewportBadge() {
    const el = document.querySelector("[data-viewport-badge]");
    if (!el || el.hidden) return;
    const pure = window.MintAdminPure;
    /* Số hiện ra = my-safe của trang: window.mySafeViewportBox trong js/main.js. Không có thì dùng innerWidth/innerHeight. */
    const box = typeof window.mySafeViewportBox === "function" ? window.mySafeViewportBox() : null;
    const w = box && Number.isFinite(box.width) ? box.width : window.innerWidth;
    const h = box && Number.isFinite(box.height) ? box.height : window.innerHeight;
    el.textContent = pure && pure.viewportBadgeText ? pure.viewportBadgeText(w, h) : "";
  }
  function syncViewportBadge(loggedIn) {
    const el = viewportBadge();
    if (!el) return;
    el.hidden = !loggedIn;
    if (!viewportBadgeBound) {
      viewportBadgeBound = true;
      window.addEventListener("resize", refreshViewportBadge);
      window.addEventListener("orientationchange", () => {
        refreshViewportBadge();
        window.setTimeout(refreshViewportBadge, 300);
      });
      if (window.visualViewport) window.visualViewport.addEventListener("resize", refreshViewportBadge);
    }
    refreshViewportBadge();
  }

  function updateChrome(session) {
    const loggedIn = Boolean(session && session.accessToken);
    const canWrite = Boolean(session && session.canWrite);
    document.documentElement.classList.toggle("is-admin-session", loggedIn);
    document.documentElement.classList.toggle("is-admin-overlay-open", anyAdminOverlayOpen());
    syncViewportBadge(loggedIn);
    if (typeof window.syncNotchLrSafe === "function") window.syncNotchLrSafe();
    document.querySelectorAll("[data-admin-auth]").forEach((el) => {
      if (loggedIn) {
        el.textContent = "Logout";
        el.setAttribute("aria-label", "Logout");
      } else {
        el.textContent = "Login";
        el.setAttribute("aria-label", "Login");
      }
    });
    syncSectionAdminBar(
      document.querySelector("[data-admin-bar]"),
      session,
      "[data-admin-manage]",
      true,
      "photos"
    );
    syncSectionAdminBar(
      document.querySelector("[data-notices-admin-bar]"),
      session,
      "[data-notices-admin-manage]",
      true,
      "news"
    );
    syncSectionAdminBar(
      document.querySelector("[data-schedule-admin-bar]"),
      session,
      "[data-schedule-admin-manage]",
      true,
      "schedule"
    );
    syncSectionAdminBar(
      document.querySelector("[data-intro-admin-bar]"),
      session,
      "[data-intro-admin-manage]",
      true,
      "intro"
    );
    syncSectionAdminBar(
      document.querySelector("[data-articles-admin-bar]"),
      session,
      "[data-articles-admin-manage]",
      true,
      "essays"
    );
    syncSectionAdminBar(
      document.querySelector("[data-hero-admin-bar]"),
      session,
      "[data-hero-admin-manage]",
      true,
      "home"
    );
    syncSectionAdminBar(
      document.querySelector("[data-bot-admin-bar]"),
      session,
      "[data-bot-admin-manage]",
      canManageBot(session),
      "bot"
    );
    const overlay = document.querySelector("[data-admin-overlay]");
    if (overlay) {
      overlay.hidden = !(canWrite && manageOpen);
      const overlayWho = overlay.querySelector("[data-admin-overlay-who]");
      if (overlayWho) {
        overlayWho.textContent = session && session.login ? `Admin · ${session.login}` : "";
      }
    }
    const newsOverlay = document.querySelector("[data-notices-admin-overlay]");
    if (newsOverlay) {
      newsOverlay.hidden = !(canWrite && newsManageOpen);
      const newsOverlayWho = newsOverlay.querySelector("[data-notices-admin-overlay-who]");
      if (newsOverlayWho) {
        newsOverlayWho.textContent = session && session.login ? `Admin · ${session.login}` : "";
      }
    }
    const scheduleOverlay = document.querySelector("[data-schedule-admin-overlay]");
    if (scheduleOverlay) {
      scheduleOverlay.hidden = !(canWrite && scheduleManageOpen);
      const scheduleOverlayWho = scheduleOverlay.querySelector(
        "[data-schedule-admin-overlay-who]"
      );
      if (scheduleOverlayWho) {
        scheduleOverlayWho.textContent =
          session && session.login ? `Admin · ${session.login}` : "";
      }
    }
    const letterOverlay = document.querySelector("[data-intro-admin-overlay]");
    if (letterOverlay) {
      letterOverlay.hidden = !(canWrite && letterManageOpen);
      const letterOverlayWho = letterOverlay.querySelector(
        "[data-intro-admin-overlay-who]"
      );
      if (letterOverlayWho) {
        letterOverlayWho.textContent =
          session && session.login ? `Admin · ${session.login}` : "";
      }
    }
    const essayOverlay = document.querySelector("[data-articles-admin-overlay]");
    if (essayOverlay) {
      essayOverlay.hidden = !(canWrite && essayManageOpen);
      const essayOverlayWho = essayOverlay.querySelector("[data-articles-admin-overlay-who]");
      if (essayOverlayWho) {
        essayOverlayWho.textContent =
          session && session.login ? `Admin · ${session.login}` : "";
      }
    }
    const homeOverlay = document.querySelector("[data-hero-admin-overlay]");
    if (homeOverlay) {
      homeOverlay.hidden = !(canWrite && homeManageOpen);
      const homeOverlayWho = homeOverlay.querySelector("[data-hero-admin-overlay-who]");
      if (homeOverlayWho) {
        homeOverlayWho.textContent = session && session.login ? `Admin · ${session.login}` : "";
      }
    }
    const botOverlay = document.querySelector("[data-bot-admin-overlay]");
    if (botOverlay) {
      botOverlay.hidden = !(canManageBot(session) && botPromptManageOpen);
      const botOverlayWho = botOverlay.querySelector("[data-bot-admin-overlay-who]");
      if (botOverlayWho) {
        botOverlayWho.textContent = session && session.login ? `Admin · ${session.login}` : "";
      }
    }
    updateDeleteSelectedBtn();
    updateNewsListActions();
    if (window.MintEssayAdmin && window.MintEssayAdmin.updateListActions) {
      window.MintEssayAdmin.updateListActions();
    }
  }

  function updateDeleteSelectedBtn() {
    const btn = document.querySelector("[data-admin-delete-selected]");
    if (!btn) return;
    const n = selected.size;
    const empty = n === 0;
    btn.hidden = false;
    btn.textContent = `Xóa (${n})`;
    btn.disabled = busy || empty;
    btn.classList.toggle("is-empty", empty);
  }

  function selKey(year, name) {
    return `${year}/${name}`;
  }

  function apiHeaders(token, jsonBody) {
    const headers = {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": "2022-11-28",
    };
    if (jsonBody) headers["Content-Type"] = "application/json";
    return headers;
  }

  async function githubJson(path, token, options = {}) {
    const res = await fetch(`https://api.github.com${path}`, {
      method: options.method || "GET",
      headers: apiHeaders(token, Boolean(options.body)),
      body: options.body ? JSON.stringify(options.body) : undefined,
    });
    if (res.status === 204) return null;
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.message || `github_${res.status}`);
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  function contentsApiPath(relPath) {
    return relPath
      .split("/")
      .filter(Boolean)
      .map((p) => encodeURIComponent(p))
      .join("/");
  }

  function yearDir(year) {
    return `${ACTIVITY_DIR}/${year}`;
  }

  function listPath(year) {
    return `${yearDir(year)}/_list.txt`;
  }

  function rootListPath() {
    return `${ACTIVITY_DIR}/_list.txt`;
  }

  /*
   * Bộ đếm chung, không bao giờ cấp lại (kiểu bộ đếm máy ảnh) — Worker giữ ở R2 counters/<loại>.json.
   * Trả { numbers, stems }. Không có endpoint / lỗi mạng → ném lỗi: KHÔNG ghi file với tên sai.
   * (Chỉnh bởi Grok Bot (Coder) — 15/12/2026, bỏ tên cũ + bỏ lùi về cách đặt tên cũ)
   */
  const COUNTER_UNAVAILABLE =
    "Chưa xin được số thứ tự file từ máy chủ (Worker chưa cập nhật hoặc lỗi mạng). Chưa lưu gì — thử lại sau.";
  const COUNTER_MISSING_TEXT = "Mất bộ đếm, hãy chạy Bảo trì.";

  /** Lỗi thiếu/hỏng bộ đếm → hiện trong khung busy, trả true. Lỗi khác → false. */
  function showCounterProblem(error) {
    const code = error && error.code;
    if (code !== "counter_missing" && code !== "counter_corrupt") return false;
    markBusyStepError();
    showBusySummary("Chưa lưu", [{ text: COUNTER_MISSING_TEXT, tone: "warn" }]);
    return true;
  }

  /*
   * Ẩn / hiện bài viết (essays/_hidden.json, chỉ bản Khách, có hiệu lực ngay, không cần Xuất bản).
   * essayHiddenInfo → { ids, published } cho admin; null khi chưa đăng nhập / lỗi.
   * (Chỉnh bởi Grok Bot (Coder) — 15/12/2026)
   */
  async function essayHiddenInfo() {
    const session = readSession();
    if (!session || !session.accessToken) return null;
    try {
      const out = await adminApi("/essays/hidden", { token: session.accessToken });
      if (!out || !Array.isArray(out.ids)) return null;
      return { ids: out.ids, published: Array.isArray(out.published) ? out.published : null };
    } catch (error) {
      return null;
    }
  }

  /* Chặn bấm mắt lần hai khi lần trước chưa xong. (Chỉnh bởi Grok Bot (Coder) — 16/12/2026) */
  let eyeToggleRunning = false;

  async function toggleEssayHidden(id, hide) {
    const session = readSession();
    if (!session || !session.accessToken || !session.canWrite || busy || eyeToggleRunning) return;
    eyeToggleRunning = true;
    try {
      const step = hide ? "Ẩn bài viết" : "Hiện bài viết";
      await beginBusySteps([step], step, { bullets: true });
      setBusyStep(0);
      let result;
      try {
        result = await adminApi("/essays/hidden", {
          token: session.accessToken,
          method: "POST",
          body: { id: String(id), hidden: Boolean(hide) },
        });
      } catch (error) {
        const msg = String((error && error.message) || "");
        result = { error: /not_published/.test(msg) ? "not_published" : "failed" };
      }
      const pure = window.MintAdminPure;
      if (!result || !result.ok) markBusyStepError();
      const lines = pure ? pure.essayHideResultLines(hide, result) : [{ text: step, tone: "info" }];
      showBusySummary(step, lines, {
        onClose: () => {
          window.dispatchEvent(new CustomEvent("mint-essay-hidden-change", { detail: { id: String(id), hidden: Boolean(hide) } }));
        },
      });
      /* Cập nhật thẻ ngay sau lưng khung kết quả. */
      if (window.MintBandReload && window.MintBandReload.articles) window.MintBandReload.articles().catch(() => {});
    } finally {
      eyeToggleRunning = false;
    }
  }

  async function reserveCounter(kind, count) {
    const n = Math.max(0, Math.floor(Number(count) || 0));
    if (!n) return { numbers: [], stems: [] };
    const session = readSession();
    if (!session || !session.accessToken) throw new Error("Chưa đăng nhập.");
    let out;
    try {
      out = await adminApi("/counters/reserve", {
        token: session.accessToken,
        method: "POST",
        body: { kind, count: n },
      });
    } catch (error) {
      if (error && (error.status === 401 || error.status === 403)) throw error;
      if (error && error.status === 409) {
        /* Thiếu hoặc hỏng bộ đếm: Worker từ chối, báo trong khung busy. (Chỉnh bởi Grok Bot (Coder) — 15/12/2026) */
        const msg = String(error.message || "");
        if (/counter_missing|counter_corrupt/.test(msg)) {
          const err = new Error(COUNTER_MISSING_TEXT);
          err.code = /counter_missing/.test(msg) ? "counter_missing" : "counter_corrupt";
          throw err;
        }
        throw new Error("Bộ đếm tên file đang bận. Chưa lưu gì — thử lại sau.");
      }
      throw new Error(COUNTER_UNAVAILABLE);
    }
    if (!out || !Array.isArray(out.stems) || out.stems.length !== n) throw new Error(COUNTER_UNAVAILABLE);
    return out;
  }

  function parseListText(text) {
    return String(text || "")
      .replace(/^\uFEFF/, "")
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((name) => name && name !== "_list.txt");
  }

  /** Số trong tên photo_0000123.webp (0 nếu không đúng mẫu). */
  function photoNumber(name) {
    const m = String(name).match(/^photo_(\d+)\./);
    return m ? parseInt(m[1], 10) : 0;
  }

  /** Năm mới → cũ. */
  function sortYearsNewestFirst(years) {
    return [...years]
      .filter((y) => /^\d{4}$/.test(y))
      .sort((a, b) => Number(b) - Number(a));
  }

  /** Ảnh id lớn = mới hơn → trên. */
  function sortNamesNewestFirst(names) {
    return [...names].sort((a, b) => {
      const idA = photoNumber(a);
      const idB = photoNumber(b);
      return idB - idA;
    });
  }

  async function getCfTextForRepoPath(relPath) {
    if (!window.MintDataApi) return null;
    if (relPath === NEWS_JSON_PATH) return window.MintDataApi.news();
    if (relPath === SCHEDULE_CSV_PATH) return window.MintDataApi.schedule();
    if (relPath === BOT_PROMPT_PATH) return window.MintDataApi.botPrompt();
    if (relPath === LETTER_ACTIVE_PATH) return window.MintDataApi.introActive();
    if (relPath === LETTER_FILES.about) return window.MintDataApi.introAbout();
    if (relPath === LETTER_FILES.message) return window.MintDataApi.introMessage();
    if (relPath === rootListPath()) return window.MintDataApi.photoYears();
    const rest = photoRel(relPath);
    if (rest) {
      const parts = rest.split("/");
      if (parts.length === 2 && parts[1] === "_list.txt") {
        return window.MintDataApi.photoYearList(parts[0]);
      }
    }
    return null;
  }

  async function getFileIfExists(token, relPath) {
    if (useCfData()) {
      const text = await getCfTextForRepoPath(relPath);
      if (text == null) return null;
      /* Tránh round-trip base64 (dễ lỗi Unicode) — decodeContent đọc `.text`. */
      return { content: "", encoding: "utf-8", text: String(text) };
    }
    const { owner, repo } = cfg();
    try {
      return await githubJson(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${contentsApiPath(
          relPath
        )}`,
        token
      );
    } catch (error) {
      if (error.status === 404) return null;
      throw error;
    }
  }

  function decodeContent(file) {
    if (!file) return "";
    if (typeof file.text === "string") return file.text;
    if (!file.content) return "";
    try {
      return decodeURIComponent(escape(atob(file.content.replace(/\n/g, ""))));
    } catch (error) {
      return atob(file.content.replace(/\n/g, ""));
    }
  }

  function utf8ToBase64(text) {
    const bytes = new TextEncoder().encode(text);
    let bin = "";
    bytes.forEach((b) => {
      bin += String.fromCharCode(b);
    });
    return btoa(bin);
  }

  function base64ToBytes(b64) {
    const bin = atob(String(b64 || "").replace(/\s/g, ""));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
    return out;
  }

  function bytesToBase64(bytes) {
    let bin = "";
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
    }
    return btoa(bin);
  }

  function essayCfRel(p) {
    const m = String(p || "").match(/^essays\/(\d{3,})\/(.+)$/);
    return m ? { id: m[1], rest: m[2] } : null;
  }

  function cfWriteKind(file) {
    const p = String((file && file.path) || "");
    /* Xóa file chạy CUỐI, sau khi list/_years/index đã ghi: lỗi giữa chừng chỉ để file mồ côi,
       không để list trỏ tới file đã mất. Xóa list cả năm xếp cùng hạng list. (Chỉnh bởi Grok Bot (Coder) — 16/12/2026) */
    if (file && file.delete) {
      const r = photoRel(p);
      if (r && r.split("/").length === 2 && r.split("/")[1] === "_list.txt") return 2;
      return 6;
    }
    if (p === "essays/_index.json") return 4;
    const essay = essayCfRel(p);
    if (essay) {
      if (essay.rest === "_meta.json") return 3;
      return 1;
    }
    const rest = photoRel(p);
    if (rest) {
      const parts = rest.split("/");
      if (parts.length >= 2 && parts[1] !== "_list.txt" && parts[1] !== "_meta.json") return 1; // media
      if (parts.length === 2 && parts[1] === "_list.txt") return 2;
      if (parts.length === 2 && parts[1] === "_meta.json") return 3;
    }
    if (p === rootListPath()) return 4;
    return 5; // news/schedule/intro…
  }

  /** Ghi R2/KV theo path kiểu repo. Media trước → list/meta sau (tránh list lệch). */
  async function commitDataToCf(token, files) {
    const ordered = [...files].sort((a, b) => cfWriteKind(a) - cfWriteKind(b));
    for (const file of ordered) {
      const p = String(file.path || "");
      if (file.delete) {
        const rest = photoRel(p);
        if (rest && rest.includes("/")) {
          const [year, ...nameParts] = rest.split("/");
          const name = nameParts.join("/");
          if (name === "_list.txt") {
            await adminApi(`/photo/${encodeURIComponent(year)}/list`, { method: "DELETE", token });
          } else if (name === "_meta.json") {
            await adminApi(`/photo/${encodeURIComponent(year)}/meta`, { method: "DELETE", token });
          } else {
            await adminApi(`/media/photo/${encodeURIComponent(year)}/${encodeURIComponent(name)}`, {
              method: "DELETE",
              token,
            });
          }
        }
        continue;
      }
      const rest = photoRel(p);
      if (rest) {
        const parts = rest.split("/");
        if (parts.length >= 2 && parts[1] !== "_list.txt" && parts[1] !== "_meta.json") {
          const year = parts[0];
          const name = parts.slice(1).join("/");
          await putMediaBytes(
            `/media/photo/${encodeURIComponent(year)}/${encodeURIComponent(name)}`,
            file.bytes || base64ToBytes(file.contentBase64),
            file.contentType || contentTypeForName(name),
            token
          );
          continue;
        }
      }
      const essayMedia = essayCfRel(p);
      if (essayMedia && essayMedia.rest !== "_meta.json" && file.bytes) {
        await putMediaBytes(
          `/media/essay/${encodeURIComponent(essayMedia.id)}/${encodeURIComponent(essayMedia.rest)}`,
          file.bytes,
          file.contentType || contentTypeForName(essayMedia.rest),
          token
        );
        continue;
      }
      const raw = file.contentBase64 || "";
      const textVal = base64ToUtf8(raw);
      if (p === NEWS_JSON_PATH) {
        await adminApi("/news", {
          method: "PUT",
          token,
          body: textVal,
          rawText: true,
          contentType: "application/json; charset=utf-8",
        });
        continue;
      }
      if (p === SCHEDULE_CSV_PATH) {
        await adminApi("/schedule", {
          method: "PUT",
          token,
          body: textVal,
          rawText: true,
          contentType: "text/csv; charset=utf-8",
        });
        continue;
      }
      if (p === BOT_PROMPT_PATH) {
        await adminApi("/bot/prompt", {
          method: "PUT",
          token,
          body: textVal,
          rawText: true,
          contentType: "text/plain; charset=utf-8",
        });
        continue;
      }
      if (p === LETTER_FILES.about) {
        await adminApi("/intro/about", { method: "PUT", token, body: textVal, rawText: true });
        continue;
      }
      if (p === LETTER_FILES.message) {
        await adminApi("/intro/message", { method: "PUT", token, body: textVal, rawText: true });
        continue;
      }
      if (p === LETTER_ACTIVE_PATH) {
        await adminApi("/intro/active", { method: "PUT", token, body: textVal, rawText: true });
        continue;
      }
      if (p === rootListPath()) {
        await adminApi("/photo/years", { method: "PUT", token, body: textVal, rawText: true });
        continue;
      }
      if (p === "essays/_index.json") {
        await adminApi("/essays/index", {
          method: "PUT",
          token,
          body: textVal,
          rawText: true,
          contentType: "application/json; charset=utf-8",
        });
        continue;
      }
      const essay = essayCfRel(p);
      if (essay) {
        if (essay.rest === "_meta.json") {
          await adminApi(`/essays/${encodeURIComponent(essay.id)}/meta`, {
            method: "PUT",
            token,
            body: textVal,
            rawText: true,
            contentType: "application/json; charset=utf-8",
          });
          continue;
        }
        await adminApi(
          `/media/essay/${encodeURIComponent(essay.id)}/${encodeURIComponent(essay.rest)}`,
          {
            method: "PUT",
            token,
            body: { contentBase64: raw, contentType: contentTypeForName(essay.rest) },
          }
        );
        continue;
      }
      if (rest) {
        const parts = rest.split("/");
        if (parts.length === 2 && parts[1] === "_list.txt") {
          await adminApi(`/photo/${encodeURIComponent(parts[0])}/list`, {
            method: "PUT",
            token,
            body: textVal,
            rawText: true,
          });
          continue;
        }
        if (parts.length === 2 && parts[1] === "_meta.json") {
          await adminApi(`/photo/${encodeURIComponent(parts[0])}/meta`, {
            method: "PUT",
            token,
            body: textVal,
            rawText: true,
            contentType: "application/json; charset=utf-8",
          });
          continue;
        }
      }
      throw new Error(`cf_unsupported_path:${p}`);
    }
    return "cf-ok";
  }

  function contentTypeForName(name) {
    const n = String(name || "").toLowerCase();
    if (n.endsWith(".webp")) return "image/webp";
    if (n.endsWith(".jpg") || n.endsWith(".jpeg")) return "image/jpeg";
    if (n.endsWith(".png")) return "image/png";
    if (n.endsWith(".gif")) return "image/gif";
    if (n.endsWith(".mp4")) return "video/mp4";
    if (n.endsWith(".mov")) return "video/quicktime";
    return "application/octet-stream";
  }

  async function commitFiles(token, files, message) {
    return withGitWrite(async () => {
      if (useCfData()) {
        return commitDataToCf(token, files);
      }
      const { owner, repo } = cfg();
      const o = encodeURIComponent(owner);
      const r = encodeURIComponent(repo);
      const maxAttempts = 6;
      let lastError = null;
      for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
        try {
          const ref = await githubJson(`/repos/${o}/${r}/git/ref/heads/main`, token);
          const baseSha = ref.object.sha;
          const baseCommit = await githubJson(`/repos/${o}/${r}/git/commits/${baseSha}`, token);
          const treeItems = [];
          for (const file of files) {
            if (file.delete) {
              treeItems.push({
                path: file.path,
                mode: "100644",
                type: "blob",
                sha: null,
              });
              continue;
            }
            const blob = await githubJson(`/repos/${o}/${r}/git/blobs`, token, {
              method: "POST",
              body: {
                content: file.contentBase64 || bytesToBase64(file.bytes || new Uint8Array(0)),
                encoding: "base64",
              },
            });
            treeItems.push({
              path: file.path,
              mode: "100644",
              type: "blob",
              sha: blob.sha,
            });
          }
          const tree = await githubJson(`/repos/${o}/${r}/git/trees`, token, {
            method: "POST",
            body: {
              base_tree: baseCommit.tree.sha,
              tree: treeItems,
            },
          });
          const commit = await githubJson(`/repos/${o}/${r}/git/commits`, token, {
            method: "POST",
            body: {
              message,
              tree: tree.sha,
              parents: [baseSha],
            },
          });
          const useForce = attempt >= maxAttempts - 1;
          await githubJson(`/repos/${o}/${r}/git/refs/heads/main`, token, {
            method: "PATCH",
            body: { sha: commit.sha, force: useForce },
          });
          return commit.sha;
        } catch (error) {
          lastError = error;
          const msg = String((error && error.message) || "");
          const ff =
            error &&
            (error.status === 409 ||
              error.status === 422 ||
              /fast.?forward/i.test(msg) ||
              /not a fast forward/i.test(msg));
          if (!ff || attempt === maxAttempts) throw error;
          await sleep(500 * attempt);
        }
      }
      throw lastError || new Error("commit_failed");
    });
  }

  async function loadYearState(token, year) {
    let names = [];
    let listOk = false;
    if (useCfData() && window.MintDataApi) {
      const apiText = await window.MintDataApi.photoYearList(year);
      if (apiText != null) {
        listOk = true;
        names = parseListText(apiText).filter((name) => name && name !== "_list.txt");
      }
      return { names, folderExists: listOk || names.length > 0 };
    }
    const listFile = await getFileIfExists(token, listPath(year));
    names = listFile ? parseListText(decodeContent(listFile)) : [];
    return { names, folderExists: Boolean(listFile) || names.length > 0 };
  }

  async function ensureRootYear(token, year) {
    const root = await getFileIfExists(token, rootListPath());
    const years = root ? parseListText(decodeContent(root)) : [];
    if (years.includes(year)) return null;
    const next = [year, ...years.filter((y) => y !== year)];
    return {
      path: rootListPath(),
      contentBase64: utf8ToBase64(`${next.join("\n")}\n`),
    };
  }

  function vietnamNow() {
    const fmt = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Ho_Chi_Minh",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    const parts = fmt.formatToParts(new Date());
    const y = parts.find((p) => p.type === "year").value;
    const mo = parts.find((p) => p.type === "month").value;
    const d = parts.find((p) => p.type === "day").value;
    return new Date(`${y}-${mo}-${d}T12:00:00+07:00`);
  }

  /**
   * Ngày dùng để xếp năm: EXIF nếu là JPEG (nhận theo byte), không thì năm sửa file,
   * cuối cùng là hôm nay. Không bao giờ ném lỗi — EXIF hỏng không làm hỏng cả lượt up (lỗi 5).
   */
  async function takenDateForFile(file) {
    try {
      const pure = window.MintAdminPure;
      if (!pure || typeof pure.photoYearFor !== "function") return vietnamNow();
      /* APP1 (EXIF) nằm đầu file, tối đa 64KB; đọc 256KB đầu là đủ, không đọc cả video. */
      const head = new Uint8Array(await file.slice(0, 256 * 1024).arrayBuffer());
      const year = pure.photoYearFor({
        bytes: head,
        lastModified: file.lastModified,
        nowYear: Number(yearFromDate(vietnamNow())),
      });
      return new Date(`${year}-07-01T12:00:00+07:00`);
    } catch (error) {
      return vietnamNow();
    }
  }

  function yearFromDate(date) {
    const fmt = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Ho_Chi_Minh",
      year: "numeric",
    });
    return fmt.format(date);
  }

  function loadImageFromFile(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        resolve(img);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("Không đọc được ảnh"));
      };
      img.src = url;
    });
  }

  function isActivityVideoFile(file) {
    if (!file) return false;
    const name = String(file.name || "");
    const type = String(file.type || "").toLowerCase();
    if (/\.mp4$/i.test(name) || type === "video/mp4") return true;
    return /\.mov$/i.test(name) || type === "video/quicktime";
  }

  function activityVideoStored(file) {
    const name = String(file.name || "");
    const type = String(file.type || "").toLowerCase();
    const mov = /\.mov$/i.test(name) || type === "video/quicktime";
    return mov
      ? { type: "video/quicktime", ext: ".mov" }
      : { type: "video/mp4", ext: ".mp4" };
  }

  /** File sai định dạng hoặc video trên 10MB không vào danh sách lưu. */
  function activityPick(fileList) {
    const files = [];
    let bad = false;
    let videoBig = false;
    Array.from(fileList || []).forEach((file) => {
      if (isActivityVideoFile(file)) {
        if (Number(file.size) > VIDEO_MAX_BYTES) videoBig = true;
        else files.push(file);
        return;
      }
      if (isAcceptableImageFile(file) && !isHeicLike(file)) {
        files.push(file);
        return;
      }
      bad = true;
    });
    const notes = [];
    if (bad) notes.push("File không hợp lệ đã bị loại bỏ.");
    if (videoBig) notes.push("Video kích thước vượt quá 10MB");
    return { files, notes };
  }

  /** Ảnh tĩnh → WebP/JPEG cạnh dài ≤1024. GIF động giữ .gif. Video giữ nguyên. */
  async function prepareActivityFile(file) {
    if (isActivityVideoFile(file)) {
      const stored = activityVideoStored(file);
      return {
        bytes: new Uint8Array(await file.arrayBuffer()),
        type: stored.type,
        ext: stored.ext,
      };
    }
    if (!window.MintImageEncode || typeof window.MintImageEncode.prepareRaster !== "function") {
      throw new Error("Không xử lý được ảnh.");
    }
    return window.MintImageEncode.prepareRaster(file, MAX_EDGE, {
      keepAnimatedGif: true,
      quality: WEBP_QUALITY,
    });
  }

  async function refreshPermissions(session) {
    if (!session || !session.accessToken) return null;
    const { owner, repo } = cfg();
    const user = await githubJson("/user", session.accessToken);
    let canWriteRepo = false;
    try {
      const perm = await githubJson(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/collaborators/${encodeURIComponent(
          user.login
        )}/permission`,
        session.accessToken
      );
      const level = String(perm.permission || "").toLowerCase();
      canWriteRepo = level === "admin" || level === "write" || level === "maintain";
    } catch (error) {
      canWriteRepo = String(user.login || "").toLowerCase() === String(owner || "").toLowerCase();
    }
    const loginLc = String(user.login || "").toLowerCase();
    const hostAdmin = isAdminHostLogin(loginLc);
    /* CF: token chỉ chứng minh username trong danh sách. Quyền repo chỉ khi còn ghi git. */
    const canWrite = useCfData() ? hostAdmin : canWriteRepo && hostAdmin;
    let denyReason = null;
    if (!canWrite) {
      denyReason = !useCfData() && !canWriteRepo ? "repo" : "host";
    }
    const next = {
      accessToken: session.accessToken,
      login: user.login,
      avatar: user.avatar_url || "",
      canWrite,
      denyReason,
      checkedAt: Date.now(),
    };
    writeSession(next);
    return next;
  }

  function beginLogin() {
    const { clientId, redirectUri, scope, exchangeUrl } = cfg();
    if (!clientId || !redirectUri) {
      setStatus("Thiếu cấu hình OAuth (clientId / redirectUri).", true);
      return;
    }
    if (!exchangeUrl) {
      setStatus("Chưa có exchangeUrl Worker.", true);
      return;
    }
    const nonce =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `s${Date.now()}${Math.random().toString(16).slice(2)}`;
    const state =
      typeof window.mintOauthStateFor === "function"
        ? window.mintOauthStateFor(location.origin, nonce)
        : nonce;
    sessionStorage.setItem(`${storageKey()}.oauth_state`, nonce);
    const url = new URL("https://github.com/login/oauth/authorize");
    url.searchParams.set("client_id", clientId);
    url.searchParams.set("redirect_uri", redirectUri);
    url.searchParams.set("scope", scope || "public_repo");
    url.searchParams.set("state", state);
    /* Sau Logout, Login phải hiện lại màn chọn tài khoản GitHub. */
    url.searchParams.set("prompt", "select_account");
    window.location.assign(url.toString());
  }

  function logout() {
    if (busy) return;
    manageOpen = false;
    selected = new Set();
    clearSession();
    if (window.MintDataApi && window.MintDataApi.clearDraftAccess) window.MintDataApi.clearDraftAccess();
    updateChrome(null);
    setStatus("Đã đăng xuất.");
    window.dispatchEvent(new CustomEvent("mint-admin-change", { detail: null }));
  }

  async function listYears(token) {
    let years = [];
    if (useCfData() && window.MintDataApi) {
      const apiText = await window.MintDataApi.photoYears();
      if (apiText != null && String(apiText).trim()) {
        years = parseListText(apiText).filter((y) => /^\d{4}$/.test(y));
      }
    } else {
      const root = await getFileIfExists(token, rootListPath());
      years = root
        ? parseListText(decodeContent(root)).filter((y) => /^\d{4}$/.test(y))
        : [];
    }
    return sortYearsNewestFirst([...new Set(years)]);
  }

  async function renderGallery(token) {
    const gallery = document.querySelector("[data-admin-gallery]");
    if (!gallery) return;
    gallery.innerHTML = `<p class="admin-overlay__muted">Đang tải gallery…</p>`;
    selected = new Set();
    updateDeleteSelectedBtn();
    try {
      if (useCfData() && !window.MintDataApi) {
        throw new Error("Thiếu MintDataApi — F5 lại trang.");
      }
      const years = await listYears(token);
      gallery.replaceChildren();
      let total = 0;
      for (const year of years) {
        const section = document.createElement("section");
        section.className = "photo-admin-year";
        section.dataset.year = year;
        const band = document.createElement("div");
        band.className = "photo-admin-year__band";
        const badge = document.createElement("span");
        badge.className = "photo-admin-year__badge";
        badge.textContent = year;
        band.append(badge);
        section.append(band);
        const grid = document.createElement("div");
        grid.className = "photo-admin-year__grid";
        let names = [];
        try {
          const state = await loadYearState(token, year);
          /* Id lớn = mới → trên (khớp view trang). */
          names = sortNamesNewestFirst(state.names);
        } catch (yearErr) {
          const err = document.createElement("p");
          err.className = "admin-overlay__muted is-error";
          err.textContent = `Lỗi năm ${year}: ${(yearErr && yearErr.message) || yearErr}`;
          grid.append(err);
          section.append(grid);
          gallery.append(section);
          continue;
        }
        total += names.length;
        if (!names.length) {
          const empty = document.createElement("p");
          empty.className = "admin-overlay__muted";
          empty.textContent = "Chưa có ảnh.";
          grid.append(empty);
        } else {
          names.forEach((name) => {
            const key = selKey(year, name);
            const cell = document.createElement("label");
            cell.className = "photo-admin-thumb";
            cell.dataset.adminThumb = "1";
            const check = document.createElement("input");
            check.type = "checkbox";
            check.disabled = busy;
            check.addEventListener("change", () => {
              if (check.checked) selected.add(key);
              else selected.delete(key);
              cell.classList.toggle("is-selected", check.checked);
              updateDeleteSelectedBtn();
            });
            const img = document.createElement("img");
            img.alt = name;
            img.loading = "lazy";
            img.decoding = "async";
            const photoUrl = mediaPublicUrl(year, name);
            img.src =
              window.MintDataApi && window.MintDataApi.cacheBust
                ? window.MintDataApi.cacheBust(photoUrl)
                : photoUrl;
            const cap = document.createElement("span");
            cap.className = "photo-admin-thumb__name";
            cap.textContent = name;
            cell.append(check, img, cap);
            grid.append(cell);
          });
        }
        section.append(grid);
        gallery.append(section);
      }
      setStatus(`Gallery: ${total} ảnh · ${years.length} năm`);
    } catch (error) {
      gallery.innerHTML = `<p class="admin-overlay__muted is-error">Không tải gallery: ${error.message}</p>`;
    }
    updateDeleteSelectedBtn();
  }

  function clearAdminShellInline(el) {
    if (!el) return;
    if (typeof window.clearOverlayInlineBox === "function") {
      window.clearOverlayInlineBox(el);
      return;
    }
    [
      "top",
      "left",
      "right",
      "bottom",
      "inset",
      "width",
      "height",
      "max-width",
      "max-height",
      "min-width",
      "min-height",
      "transform",
    ].forEach((prop) => el.style.removeProperty(prop));
  }

  function adminIsPortrait() {
    if (typeof window.isPortraitWindow === "function") return window.isPortraitWindow();
    const vv = window.visualViewport;
    const w = vv && Number.isFinite(vv.width) ? vv.width : window.innerWidth;
    const h = vv && Number.isFinite(vv.height) ? vv.height : window.innerHeight;
    return h > w;
  }

  /** CSS inset:0 + class pad safe cạnh ngắn — không JS px size. */
  function placeAdminShell() {
    const portrait = adminIsPortrait();
    const overlay = document.querySelector("[data-admin-overlay]");
    if (overlay && !overlay.hidden) {
      clearAdminShellInline(overlay);
      overlay.classList.toggle("admin-overlay--portrait", portrait);
      overlay.classList.toggle("admin-overlay--landscape", !portrait);
    }
    const newsOverlay = document.querySelector("[data-notices-admin-overlay]");
    if (newsOverlay && !newsOverlay.hidden) {
      clearAdminShellInline(newsOverlay);
      newsOverlay.classList.toggle("admin-overlay--portrait", portrait);
      newsOverlay.classList.toggle("admin-overlay--landscape", !portrait);
    }
    const scheduleOverlay = document.querySelector("[data-schedule-admin-overlay]");
    if (scheduleOverlay && !scheduleOverlay.hidden) {
      clearAdminShellInline(scheduleOverlay);
      scheduleOverlay.classList.toggle("admin-overlay--portrait", portrait);
      scheduleOverlay.classList.toggle("admin-overlay--landscape", !portrait);
    }
    const letterOverlay = document.querySelector("[data-intro-admin-overlay]");
    if (letterOverlay && !letterOverlay.hidden) {
      clearAdminShellInline(letterOverlay);
      letterOverlay.classList.toggle("admin-overlay--portrait", portrait);
      letterOverlay.classList.toggle("admin-overlay--landscape", !portrait);
    }
    const homeOverlay = document.querySelector("[data-hero-admin-overlay]");
    if (homeOverlay && !homeOverlay.hidden) {
      clearAdminShellInline(homeOverlay);
      homeOverlay.classList.toggle("admin-overlay--portrait", portrait);
      homeOverlay.classList.toggle("admin-overlay--landscape", !portrait);
    }
    const essayOverlay = document.querySelector("[data-articles-admin-overlay]");
    if (essayOverlay && !essayOverlay.hidden) {
      clearAdminShellInline(essayOverlay);
      essayOverlay.classList.toggle("admin-overlay--portrait", portrait);
      essayOverlay.classList.toggle("admin-overlay--landscape", !portrait);
    }
    const botOverlay = document.querySelector("[data-bot-admin-overlay]");
    if (botOverlay && !botOverlay.hidden) {
      clearAdminShellInline(botOverlay);
      botOverlay.classList.toggle("admin-overlay--portrait", portrait);
      botOverlay.classList.toggle("admin-overlay--landscape", !portrait);
    }
    const chatMonitorOverlay = document.querySelector("[data-chat-monitor-overlay]");
    if (chatMonitorOverlay && !chatMonitorOverlay.hidden) {
      clearAdminShellInline(chatMonitorOverlay);
      chatMonitorOverlay.classList.toggle("admin-overlay--portrait", portrait);
      chatMonitorOverlay.classList.toggle("admin-overlay--landscape", !portrait);
    }
    /* Hộp thoại Bảo trì (js/maintenance-ui.js). (Chỉnh bởi Grok Bot (Coder) — 14/12/2026) */
    const maintOverlay = document.querySelector("[data-maint-overlay]");
    if (maintOverlay && !maintOverlay.hidden) {
      clearAdminShellInline(maintOverlay);
      maintOverlay.classList.toggle("admin-overlay--portrait", portrait);
      maintOverlay.classList.toggle("admin-overlay--landscape", !portrait);
    }
    const busyEl = document.querySelector("[data-admin-busy]");
    if (busyEl && !busyEl.hidden) {
      clearAdminShellInline(busyEl);
      busyEl.classList.toggle("admin-busy--portrait", portrait);
      busyEl.classList.toggle("admin-busy--landscape", !portrait);
    }
  }

  function windowStack() {
    return window.MintWindowStack || null;
  }

  function stackRemove(id) {
    const api = windowStack();
    if (api) api.remove(id);
  }

  /** Đóng overlay (X hoặc sau Lưu): xóa status. Không cuộn — cuộn chỉ sau khi section tải lại. */
  function afterAdminOverlayClosed() {
    setStatus("");
    updateChrome(readSession());
  }

  function softClosePhotosOverlay() {
    manageOpen = false;
    selected = new Set();
    closeAdminCluster("admin-photos");
    const overlay = document.querySelector("[data-admin-overlay]");
    if (overlay) overlay.hidden = true;
    stackRemove("admin-photos");
    afterAdminOverlayClosed("intro");
  }

  function softCloseNewsOverlay() {
    newsManageOpen = false;
    newsSelected = new Set();
    newsEditIndex = null;
    newsEditorBaseline = "";
    closeAdminCluster("admin-news");
    const overlay = document.querySelector("[data-notices-admin-overlay]");
    if (overlay) overlay.hidden = true;
    stackRemove("admin-news");
    afterAdminOverlayClosed("notices");
  }

  function softCloseScheduleOverlay() {
    scheduleManageOpen = false;
    scheduleData = null;
    scheduleBaseline = "";
    closeAdminCluster("admin-schedule");
    const overlay = document.querySelector("[data-schedule-admin-overlay]");
    if (overlay) overlay.hidden = true;
    stackRemove("admin-schedule");
    afterAdminOverlayClosed("schedule");
  }

  function softCloseLetterOverlay() {
    letterManageOpen = false;
    letterTexts = { about: "", message: "" };
    letterBaselines = { about: "", message: "" };
    letterKind = "about";
    letterActiveBaseline = "about";
    letterMedia = { background: false, portrait: true, ink: "white", edge: "blur" };
    letterMediaBaseline = { background: false, portrait: true, ink: "white", edge: "blur" };
    letterMediaFileReady.background = false;
    letterMediaFileReady.portrait = false;
    letterMediaPending.background = null;
    letterMediaPending.portrait = null;
    letterMediaStage.background += 1;
    letterMediaStage.portrait += 1;
    if (window.MintIntroMedia && typeof window.MintIntroMedia.applySaved === "function") {
      window.MintIntroMedia.applySaved();
    }
    closeAdminCluster("admin-letter");
    const overlay = document.querySelector("[data-intro-admin-overlay]");
    if (overlay) overlay.hidden = true;
    stackRemove("admin-letter");
    afterAdminOverlayClosed("intro");
  }

  function softCloseEssayOverlay() {
    essayManageOpen = false;
    closeAdminCluster("admin-essay");
    const overlay = document.querySelector("[data-articles-admin-overlay]");
    if (overlay) overlay.hidden = true;
    stackRemove("admin-essay");
    afterAdminOverlayClosed("articles");
  }

  function softCloseBotPromptOverlay() {
    botPromptManageOpen = false;
    botPromptText = "";
    botPromptBaseline = "";
    botModelName = DEFAULT_GEMINI_MODEL;
    botModelBaseline = DEFAULT_GEMINI_MODEL;
    botModel2Name = DEFAULT_GEMINI_MODEL_2;
    botModel2Baseline = DEFAULT_GEMINI_MODEL_2;
    closeAdminCluster("admin-bot");
    const overlay = document.querySelector("[data-bot-admin-overlay]");
    if (overlay) overlay.hidden = true;
    stackRemove("admin-bot");
    afterAdminOverlayClosed("contact");
  }

  function normalizeAppearance(obj) {
    if (window.MintSiteAppearance && typeof window.MintSiteAppearance.normalize === "function") {
      return window.MintSiteAppearance.normalize(obj);
    }
    return { logo: "white", nav: "white", slogan: "white" };
  }

  function appearanceSnapshot() {
    return JSON.stringify(normalizeAppearance(appearanceDraft));
  }

  function appearanceIsDirty() {
    return appearanceSnapshot() !== JSON.stringify(normalizeAppearance(appearanceBaseline));
  }

  function heroHasPending() {
    return Boolean(heroPending.landscape || heroPending.portrait);
  }

  function homeManageIsDirty() {
    return appearanceIsDirty() || heroHasPending();
  }

  const HERO_SLOT_HINT = {
    landscape: "Cho màn hình ngang",
    portrait: "Cho màn hình dọc",
  };

  function updateHeroPickUi() {
    for (const slot of ["landscape", "portrait"]) {
      const hint = document.querySelector(`[data-hero-admin-file-hint="${slot}"]`);
      if (!hint) continue;
      const pending = heroPending[slot];
      hint.textContent = pending
        ? `${HERO_SLOT_HINT[slot]} — ${pending.file.name}`
        : HERO_SLOT_HINT[slot];
    }
  }

  function resetHeroPending() {
    heroPending.landscape = null;
    heroPending.portrait = null;
    heroStageToken.landscape += 1;
    heroStageToken.portrait += 1;
  }

  function clearHeroPendingPreview() {
    resetHeroPending();
    if (window.MintHeroImage && typeof window.MintHeroImage.clearPreviews === "function") {
      window.MintHeroImage.clearPreviews();
    } else if (window.MintHeroImage && typeof window.MintHeroImage.loadFromCf === "function") {
      window.MintHeroImage.loadFromCf();
    }
    updateHeroPickUi();
  }

  function syncAppearanceDraftFromForm() {
    const form = document.querySelector("[data-hero-admin-form]");
    if (!form) return;
    const logo = form.querySelector('input[name="home-logo"]:checked');
    const nav = form.querySelector('input[name="home-nav"]:checked');
    const slogan = form.querySelector('input[name="home-slogan"]:checked');
    if (logo) appearanceDraft.logo = logo.value;
    if (nav) appearanceDraft.nav = nav.value;
    if (slogan) appearanceDraft.slogan = slogan.value;
    const norm = normalizeAppearance(appearanceDraft);
    Object.assign(appearanceDraft, norm);
    if (window.MintSiteAppearance && typeof window.MintSiteAppearance.apply === "function") {
      window.MintSiteAppearance.apply(norm);
    }
  }

  function updateHomeAppearanceSaveState() {
    const saveBtn = document.querySelector("[data-hero-admin-save]");
    if (!saveBtn) return;
    syncAppearanceDraftFromForm();
    const dirty = homeManageIsDirty();
    saveBtn.disabled = busy || !dirty;
    saveBtn.classList.toggle("is-empty", !dirty);
  }

  async function loadAppearanceData() {
    const url = appearancePublicUrl();
    if (!url) throw new Error("Thiếu cấu hình dataApiBase.");
    const res = await fetch(`${url}${url.includes("?") ? "&" : "?"}t=${Date.now()}`, {
      method: "GET",
      cache: "no-store",
      headers: adminDraftHeaders(),
    });
    if (res.status === 404) {
      throw appearanceApiUnavailableError();
    }
    let pub = null;
    if (res.ok) {
      try {
        pub = await res.json();
      } catch (error) {
        pub = null;
      }
    }
    const norm = normalizeAppearance(pub || appearanceBaseline);
    Object.assign(appearanceBaseline, norm);
    Object.assign(appearanceDraft, { ...norm });
  }

  function appearancePublicUrl() {
    if (useCfData()) {
      const fn = window.MintDataApi && window.MintDataApi.siteAppearanceUrl;
      return typeof fn === "function" ? fn() : `${dataApiBase()}/site/appearance`;
    }
    return `${dataApiBase()}/site/appearance`;
  }

  function softCloseHomeOverlay() {
    homeManageOpen = false;
    clearHeroPendingPreview();
    Object.assign(appearanceDraft, normalizeAppearance(appearanceBaseline));
    if (window.MintSiteAppearance && typeof window.MintSiteAppearance.apply === "function") {
      window.MintSiteAppearance.apply(appearanceBaseline);
    }
    closeAdminCluster("admin-home");
    const overlay = document.querySelector("[data-hero-admin-overlay]");
    if (overlay) overlay.hidden = true;
    stackRemove("admin-home");
    afterAdminOverlayClosed("home");
  }

  /**
   * Đóng overlay admin khác trước khi mở một overlay mới.
   * Dirty → confirm; user hủy → không mở overlay mới.
   * @returns {boolean} false = giữ overlay hiện tại
   */
  function softCloseOthersFor(exceptId) {
    const dirtyMsg = "Có thay đổi chưa lưu. Đóng và bỏ thay đổi?";
    const slots = [
      {
        id: "admin-photos",
        open: () => manageOpen,
        isDirty: null,
        soft: softClosePhotosOverlay,
      },
      {
        id: "admin-news",
        open: () => newsManageOpen,
        isDirty: () => newsIsDirty(),
        soft: softCloseNewsOverlay,
      },
      {
        id: "admin-schedule",
        open: () => scheduleManageOpen,
        isDirty: () => scheduleIsDirty(),
        soft: softCloseScheduleOverlay,
      },
      {
        id: "admin-letter",
        open: () => letterManageOpen,
        isDirty: () => letterIsDirty(),
        soft: softCloseLetterOverlay,
      },
      {
        id: "admin-essay",
        open: () => essayManageOpen,
        isDirty: () =>
          typeof window.MintEssayAdminIsDirty === "function"
            ? window.MintEssayAdminIsDirty()
            : false,
        soft: softCloseEssayOverlay,
      },
      {
        id: "admin-home",
        open: () => homeManageOpen,
        isDirty: () => homeManageIsDirty(),
        soft: softCloseHomeOverlay,
      },
      {
        id: "admin-bot",
        open: () => botPromptManageOpen,
        isDirty: () => botPromptIsDirty(),
        soft: softCloseBotPromptOverlay,
      },
    ];
    for (const slot of slots) {
      if (slot.id === exceptId) continue;
      if (!slot.open()) continue;
      if (typeof slot.isDirty === "function" && slot.isDirty()) {
        if (!window.confirm(dirtyMsg)) return false;
      }
      slot.soft();
    }
    return true;
  }

  function focusAdminClose(closeSel) {
    const api = windowStack();
    if (api) {
      api.focusTop();
      return;
    }
    const btn = document.querySelector(closeSel);
    if (btn) btn.focus();
  }

  function pushAdminWindow(id, overlaySel, closeSel, opts) {
    const api = windowStack();
    if (!api) return;
    const options = opts || {};
    api.push({
      id,
      getElement: () => document.querySelector(overlaySel),
      getCloseButton: () => document.querySelector(closeSel),
      isDirty: options.isDirty,
      confirmMessage: options.confirmMessage,
      onClose: () =>
        typeof options.onClose === "function" ? options.onClose() : undefined,
    });
  }

  /** Quy tắc 1: scrim 50% + panel. Cha nhớ scrollTop. Không khóa cuộn. */
  function openAdminCluster(id, overlaySel) {
    const panel = document.querySelector(overlaySel);
    if (!panel) return;
    if (window.MintD0Cluster) {
      window.MintD0Cluster.open({ id, panel });
      adminScrollLocked = window.MintD0Cluster.size() > 0;
      return;
    }
    if (adminScrollLocked) {
      panel.hidden = false;
      return;
    }
    if (window.MintPageScrollLock) window.MintPageScrollLock.lock();
    adminScrollLocked = true;
    panel.hidden = false;
  }

  function closeAdminCluster(id) {
    if (window.MintD0Cluster) {
      if (window.MintD0Cluster.isOpen(id)) window.MintD0Cluster.close({ id });
      adminScrollLocked = window.MintD0Cluster.size() > 0;
      return;
    }
    if (!adminScrollLocked) return;
    if (window.MintPageScrollLock) window.MintPageScrollLock.unlock();
    adminScrollLocked = false;
  }

  function lockAdminPageScroll() {
    /* Legacy: ưu tiên openAdminCluster. Giữ khi fallback không có panel. */
    if (adminScrollLocked) return;
    if (window.MintPageScrollLock) window.MintPageScrollLock.lock();
    adminScrollLocked = true;
  }

  function unlockAdminPageScroll() {
    if (window.MintD0Cluster && window.MintD0Cluster.size() > 0) {
      [
        "admin-photos",
        "admin-news",
        "admin-schedule",
        "admin-letter",
        "admin-home",
        "admin-essay",
        "admin-bot",
        "admin-chat-monitor",
      ].forEach((id) => {
        if (window.MintD0Cluster.isOpen(id)) window.MintD0Cluster.close({ id });
      });
      adminScrollLocked = false;
      return;
    }
    if (!adminScrollLocked) return;
    if (window.MintPageScrollLock) window.MintPageScrollLock.unlock();
    adminScrollLocked = false;
  }

  async function openManage() {
    const session = readSession();
    if (!session || !session.canWrite || busy) return;
    if (typeof window.closeSiteNav === "function") window.closeSiteNav();
    if (!softCloseOthersFor("admin-photos")) return;
    manageOpen = true;
    selected = new Set();
    activeBusySteps = BUSY_STEPS;
    openAdminCluster("admin-photos", "[data-admin-overlay]");
    updateChrome(session);
    placeAdminShell();
    setStatus("");
    try {
      await renderGallery(session.accessToken);
    } catch (error) {
      setStatus(error.message || "Không mở được gallery.", true);
    }
    pushAdminWindow("admin-photos", "[data-admin-overlay]", "[data-admin-close]", {
      onClose: () => closeManageToMain(),
    });
  }

  /**
   * Đóng mọi overlay admin + F5 đầy đủ về đúng section
   * (cần F5 để trang public đọc lại data Pages — không soft/nửa refresh).
   */
  function teardownAdminShellBeforeReload() {
    [
      "admin-photos",
      "admin-news",
      "admin-schedule",
      "admin-letter",
      "admin-home",
      "admin-essay",
      "admin-bot",
    ].forEach((id) => {
      closeAdminCluster(id);
      stackRemove(id);
    });
    document
      .querySelectorAll(
        "[data-admin-overlay],[data-notices-admin-overlay],[data-schedule-admin-overlay],[data-intro-admin-overlay],[data-hero-admin-overlay],[data-articles-admin-overlay],[data-bot-admin-overlay]"
      )
      .forEach((el) => {
        el.hidden = true;
      });
    setBusy(false);
  }

  function reloadAdminToSection(sectionId) {
    setStatus("");
    manageOpen = false;
    newsManageOpen = false;
    scheduleManageOpen = false;
    letterManageOpen = false;
    homeManageOpen = false;
    essayManageOpen = false;
    botPromptManageOpen = false;
    teardownAdminShellBeforeReload();
    selected = new Set();
    newsSelected = new Set();
    newsEditIndex = null;
    scheduleData = null;
    letterTexts = { about: "", message: "" };
    letterBaselines = { about: "", message: "" };
    letterKind = "about";
    letterActiveBaseline = "about";
    botPromptText = "";
    botPromptBaseline = "";
    botModelName = DEFAULT_GEMINI_MODEL;
    botModelBaseline = DEFAULT_GEMINI_MODEL;
    botModel2Name = DEFAULT_GEMINI_MODEL_2;
    botModel2Baseline = DEFAULT_GEMINI_MODEL_2;
    /* Sau F5: đỉnh band, không pixel lúc mở (pixel bị kẹp khi trang còn thấp). */
    try {
      sessionStorage.setItem(AFTER_RELOAD_KEY, sectionId || "");
      sessionStorage.removeItem(SCROLL_Y_KEY);
    } catch (error) {
      /* ignore */
    }
    if ("scrollRestoration" in history) {
      try {
        history.scrollRestoration = "manual";
      } catch (error) {
        /* ignore */
      }
    }
    /*
     * Chỉ dùng sessionStorage để nhớ section — gỡ hash trước F5.
     * Hash `#photo-rail` (lần đóng Quản lý ảnh) khiến trình duyệt native-scroll
     * vào rail ảnh dù vừa lưu lịch/thông báo.
     */
    const clean = `${location.pathname}${location.search}`;
    try {
      history.replaceState(null, "", clean);
    } catch (error) {
      /* ignore */
    }
    window.location.reload();
  }

  /** Lưu essays (meta/parts/index). Busy đã mở ở nút Lưu/Xóa: chỉ Chuyển và Hoàn thành. */
  async function persistEssayFiles(token, files, message, afterCommit) {
    if (!busy) await beginBusyCheck(BUSY_STEPS_COMMIT);
    try {
      markBusySend();
      setStatus(useCfData() ? "Đang lưu bài viết lên host…" : "Đang commit bài viết…");
      await commitFiles(token, files, message);
      if (typeof afterCommit === "function") await afterCommit();
      await finishBusyAndReload("articles");
      return true;
    } catch (error) {
      const msg = String((error && error.message) || "Lưu thất bại.");
      setStatus(
        /fast.?forward/i.test(msg)
          ? "GitHub bận cập nhật nhánh — thử lại lần nữa."
          : msg,
        true
      );
      setBusy(false);
      return false;
    }
  }

  /** Giao diện hero không đổi ảnh: «Hoàn thành» đếm 1 → 3 rồi đóng. Tải màu sau khi tắt busy. */
  async function finishHomeAppearanceSave() {
    if (activeBusySteps[busyStepIndex] !== "Hoàn thành") setBusyProgress(busyDoneStep());
    await holdBusyDoneIdle();
    softCloseHomeOverlay();
    setBusy(false);
    const session = readSession();
    if (session) updateChrome(session);
    if (window.MintSiteAppearance && typeof window.MintSiteAppearance.loadFromCf === "function") {
      try {
        await window.MintSiteAppearance.loadFromCf();
      } catch (error) {
        /* đã apply preview */
      }
    }
    updateHomeAppearanceSaveState();
    setStatus("");
  }

  /** Đóng đúng popup vừa Lưu/Xóa. Cụm cuối phục hồi scrollTop trước khi gỡ. */
  function closeSavedAdminOverlay(sectionId) {
    if (sectionId === "articles") softCloseEssayOverlay();
    else if (sectionId === "photo-rail") softClosePhotosOverlay();
    else if (sectionId === "notices") softCloseNewsOverlay();
    else if (sectionId === "schedule") softCloseScheduleOverlay();
    else if (sectionId === "intro") softCloseLetterOverlay();
    else if (sectionId === "home") softCloseHomeOverlay();
    else if (sectionId === "contact") softCloseBotPromptOverlay();
  }

  /** Việc thật ở «Hoàn thành». Bot không có band để tải — trả null. */
  function sectionReloadTask(sectionId) {
    const api = window.MintBandReload;
    if (sectionId === "schedule" && api && api.schedule) return () => api.schedule();
    if (sectionId === "notices" && api && api.notices) return () => api.notices();
    if (sectionId === "articles" && api && api.articles) return () => api.articles();
    if (sectionId === "intro" && api && api.intro) return () => api.intro();
    if (sectionId === "photo-rail" && api && api.photos) return () => api.photos();
    if (
      sectionId === "home" &&
      window.MintHeroImage &&
      typeof window.MintHeroImage.loadFromCf === "function"
    ) {
      return () => window.MintHeroImage.loadFromCf();
    }
    return null;
  }

  /**
   * Lưu/Xóa thành công: «Hoàn thành» đếm thuận trong lúc tải section.
   * Hết việc thì đóng. Không có việc thì đếm tới 3 rồi đóng.
   * Phục hồi scrollTop, đóng overlay cha, tắt busy. Không F5.
   */
  async function finishBusyAndReload(sectionId) {
    if (activeBusySteps[busyStepIndex] !== "Hoàn thành") setBusyProgress(busyDoneStep());
    const reload = sectionReloadTask(sectionId);
    try {
      if (reload) await reload();
      else await holdBusyDoneIdle();
    } catch (error) {
      /* Host đã lưu. Vẫn phục hồi scrollTop và đóng. */
    }
    stopBusyDoneCount();
    closeSavedAdminOverlay(sectionId);
    setBusy(false);
    setStatus("");
    if (window.MintPublish && window.MintPublish.refresh) window.MintPublish.refresh();
  }

  /** Đóng overlay: gỡ cửa sổ. Không tải lại, không cuộn. */
  function closeManageToMain() {
    if (busy) return;
    softClosePhotosOverlay();
  }

  function exitNewsEditorToList() {
    newsEditIndex = null;
    newsEditorBaseline = "";
    setStatus("");
    renderNewsList();
  }

  function newsEditInOverlayOpts() {
    const api = window.MintAdminEditInOverlay;
    const msg = api ? api.DEFAULT_DISCARD_MSG : "";
    return {
      isEditing: () => newsEditIndex !== null,
      isDirty: newsIsDirty,
      onBackToList: exitNewsEditorToList,
      confirmMessage: msg,
    };
  }

  /** Thoát form sửa tin → list (`MintAdminEditInOverlay`). */
  function leaveNewsEditor(opts) {
    const api = window.MintAdminEditInOverlay;
    if (!api) return "not-editing";
    return api.leaveAdminSubform({
      ...newsEditInOverlayOpts(),
      skipConfirm: Boolean(opts && opts.skipConfirm),
    });
  }

  /** X / Escape: đang sửa → về list; đang list → đóng overlay. */
  function onNewsOverlayClose() {
    const api = window.MintAdminEditInOverlay;
    if (!api) {
      closeNewsManageToMain();
      return;
    }
    return api.onAdminManageOverlayClose({
      ...newsEditInOverlayOpts(),
      isBusy: () => busy,
      closeManage: closeNewsManageToMain,
    });
  }

  function closeNewsManageToMain() {
    if (busy) return;
    softCloseNewsOverlay();
  }

  function closeEssayManageToMain() {
    if (busy) return;
    softCloseEssayOverlay();
  }

  function requestAdminClose(id) {
    const api = windowStack();
    if (api) api.requestClose(id);
    else if (id === "admin-photos") closeManageToMain();
    else if (id === "admin-news") closeNewsManageToMain();
    else if (id === "admin-essay") closeEssayManageToMain();
    else if (id === "admin-schedule") closeScheduleManageToMain();
    else if (id === "admin-letter") closeLetterManageToMain();
    else if (id === "admin-home") closeHomeManageToMain();
    else if (id === "admin-bot") closeBotPromptManageToMain();
  }

  async function openEssayManage() {
    const session = readSession();
    if (!session || !session.canWrite || busy) return;
    if (typeof window.closeSiteNav === "function") window.closeSiteNav();
    if (!softCloseOthersFor("admin-essay")) return;
    essayManageOpen = true;
    activeBusySteps = BUSY_STEPS;
    updateChrome(session);
    placeAdminShell();
    setStatus("");
    /* ensureOverlay + Quy tắc 1 open trong admin-essays openOverlay. */
    window.dispatchEvent(new CustomEvent("mint-articles-admin-open", { detail: session }));
  }

  function maybeScrollAfterReload() {
    let sectionId = "";
    try {
      sectionId = sessionStorage.getItem(AFTER_RELOAD_KEY) || "";
      sessionStorage.removeItem(AFTER_RELOAD_KEY);
      sessionStorage.removeItem(SCROLL_Y_KEY);
    } catch (error) {
      return;
    }
    if (!sectionId) return;
    if ("scrollRestoration" in history) {
      try {
        history.scrollRestoration = "manual";
      } catch (error) {
        /* ignore */
      }
    }
    if (typeof window.scrollToBandTop === "function") window.scrollToBandTop(sectionId);
  }

  /** Nén ảnh còn thiếu khi đang ở bước Chuẩn bị, trước lần Chuyển duy nhất. */
  async function ensureHeroEncoded(slot) {
    const pending = heroPending[slot];
    if (!pending || pending.encoded) return;
    showBusyLabel(STEP_PREP);
    if (!window.MintHeroImage || typeof window.MintHeroImage.encodeFile !== "function") {
      throw new Error("Không xử lý được ảnh.");
    }
    const encoded = await window.MintHeroImage.encodeFile(pending.file, slot);
    pending.encoded = encoded;
    const heroBlob = new Blob([encoded.bytes], { type: encoded.type });
    if (typeof window.MintHeroImage.applyFromBlob === "function") {
      await window.MintHeroImage.applyFromBlob(heroBlob, slot);
    }
  }

  async function persistHeroWebpFromFile(slot, token) {
    const pending = heroPending[slot];
    if (!pending) return;
    const encoded = pending.encoded;
    if (!encoded) throw new Error("Không xử lý được ảnh.");
    setStatus(`Đang lưu ảnh hero ${slot === "portrait" ? "dọc" : "ngang"}…`);
    try {
      await putMediaBytes(`/media/hero/${slot}`, encoded.bytes, encoded.type, token);
    } catch (error) {
      throw new Error(
        `Không lưu được ảnh hero ${slot === "portrait" ? "dọc" : "ngang"}: ${humanAdminError(error)}`
      );
    }
    heroPending[slot] = null;
    updateHeroPickUi();
    return (
      (window.MintDataApi && typeof window.MintDataApi.mediaHeroUrl === "function"
        ? window.MintDataApi.mediaHeroUrl(slot)
        : "") || `${dataApiBase()}/media/hero/${slot}`
    );
  }

  async function stageHeroPendingFile(file, slot) {
    if (slot !== "landscape" && slot !== "portrait") return;
    if (!file) return;
    if (isHeicLike(file) || !isAcceptableImageFile(file)) {
      window.alert("Ảnh sai định dạng.");
      return;
    }
    const stageId = ++heroStageToken[slot];
    try {
      if (!window.MintHeroImage || typeof window.MintHeroImage.encodeFile !== "function") {
        throw new Error("Không xử lý được ảnh.");
      }
      const encoded = await runImageEncode(() => window.MintHeroImage.encodeFile(file, slot));
      if (stageId !== heroStageToken[slot]) return;
      heroPending[slot] = { file, encoded };
      updateHeroPickUi();
      updateHomeAppearanceSaveState();
      const heroBlob = new Blob([encoded.bytes], { type: encoded.type });
      if (typeof window.MintHeroImage.applyFromBlob === "function") {
        await window.MintHeroImage.applyFromBlob(heroBlob, slot);
      }
      setStatus("");
    } catch (error) {
      if (stageId !== heroStageToken[slot]) return;
      window.alert(error.message || "Không xử lý được ảnh.");
    }
  }

  async function uploadFiles(fileList) {
    /* FileList sống: phải chép trước mọi await / trước khi xóa input. */
    const all = Array.from(fileList || []);
    const session = readSession();
    if (!session || !session.accessToken) {
      setStatus("Chưa đăng nhập — bấm Login trên menu.", true);
      return;
    }
    if (!session.canWrite) {
      setStatus(adminWhoText(session), true);
      return;
    }
    if (busy) return;
    const picked = activityPick(all);
    if (picked.notes.length) window.alert(picked.notes.join("\n"));
    if (!picked.files.length) return;
    await beginBusyCheck(BUSY_STEPS_PREP);
    const files = picked.files;
    passBusyCheck();
    setStatus(`Đang xử lý ${files.length} ảnh…`);
    let lastYear = "";
    let lastName = "";
    try {
      const yearStates = new Map();
      const changesByPath = new Map();
      const addedNames = [];
      const oversized = [];
      const rootYears = new Set();
      const encodedItems = [];

      async function yearState(year) {
        if (!yearStates.has(year)) {
          const remote = await loadYearState(session.accessToken, year);
          yearStates.set(year, { names: [...remote.names] });
        }
        return yearStates.get(year);
      }

      showBusyLabel(STEP_PREP);
      for (let i = 0; i < files.length; i += 1) {
        const file = files[i];
        showBusyLabel(STEP_PREP);
        setStatus(`Ảnh ${i + 1}/${files.length}: ${file.name}…`);
        const taken = await takenDateForFile(file);
        const year = yearFromDate(taken);
        let encoded;
        try {
          encoded = await prepareActivityFile(file);
        } catch (error) {
          if (error && error.code === "gif-too-big") {
            oversized.push(error.message);
            continue;
          }
          throw error;
        }
        rootYears.add(year);
        await yearState(year);
        encodedItems.push({ year, encoded });
      }

      /* Tên ảnh = số bộ đếm chung (photo_0000125.webp…), không theo năm. Không xin được số → dừng, không ghi gì. */
      const reserved = encodedItems.length ? await reserveCounter("photo", encodedItems.length) : null;
      encodedItems.forEach(({ year, encoded }, index) => {
        const state = yearStates.get(year);
        const stem = reserved.stems[index];
        const fileName = `${stem}${encoded.ext || ".webp"}`;
        state.names.push(fileName);
        changesByPath.set(`${yearDir(year)}/${fileName}`, {
          path: `${yearDir(year)}/${fileName}`,
          bytes: encoded.bytes,
          contentType: encoded.type,
        });
        lastYear = year;
        lastName = fileName;
        addedNames.push(`${year}/${fileName}`);
      });

      for (const [year, state] of yearStates) {
        changesByPath.set(listPath(year), {
          path: listPath(year),
          contentBase64: utf8ToBase64(
            state.names.length ? `${state.names.join("\n")}\n` : ""
          ),
        });
      }

      const root = await getFileIfExists(session.accessToken, rootListPath());
      let rootYearsList = root ? parseListText(decodeContent(root)) : [];
      let rootChanged = false;
      [...rootYears].forEach((year) => {
        if (!rootYearsList.includes(year)) {
          rootYearsList = [year, ...rootYearsList.filter((y) => y !== year)];
          rootChanged = true;
        }
      });
      const sortedYears = sortYearsNewestFirst(rootYearsList);
      if (sortedYears.join("\n") !== rootYearsList.join("\n")) {
        rootYearsList = sortedYears;
        rootChanged = true;
      }
      if (rootChanged) {
        changesByPath.set(rootListPath(), {
          path: rootListPath(),
          contentBase64: utf8ToBase64(`${rootYearsList.join("\n")}\n`),
        });
      }

      if (!addedNames.length) {
        window.alert(oversized.join("\n") || "Không xử lý được ảnh.");
        setBusy(false);
        return;
      }
      if (oversized.length) window.alert(oversized.join("\n"));
      markBusySend();
      setStatus(
        useCfData()
          ? `Đang lưu ${addedNames.length} ảnh lên host…`
          : `Đang commit ${addedNames.length} ảnh lên GitHub…`
      );
      await commitFiles(
        session.accessToken,
        [...changesByPath.values()],
        `Admin: thêm ${addedNames.join(", ")}`
      );

      setBusyProgress(busyDoneStep());
      setStatus(`Đã lưu ${addedNames.length} ảnh.`);
      await finishBusyAndReload("photo-rail");
      return;
    } catch (error) {
      if (showCounterProblem(error)) return;
      setStatus(humanAdminError(error), true);
      setBusy(false);
    }
  }

  async function removeSelected() {
    const session = readSession();
    if (!session || !session.canWrite) return;
    if (busy) return;
    const items = [...selected].map((key) => {
      const i = key.indexOf("/");
      return { year: key.slice(0, i), name: key.slice(i + 1) };
    });
    if (!items.length) return;
    if (
      !window.confirm(
        `Gỡ ${items.length} ảnh đã chọn?`
      )
    ) {
      return;
    }
    await beginBusyCheck(BUSY_STEPS_PREP);
    passBusyCheck();
    setStatus(`Đang gỡ ${items.length} ảnh…`);
    try {
      const byYear = new Map();
      items.forEach(({ year, name }) => {
        if (!byYear.has(year)) byYear.set(year, new Set());
        byYear.get(year).add(name);
      });
      const changes = [];
      const droppedYears = [];
      const keptYears = new Map();
      showBusyLabel(STEP_PREP);
      for (const [year, namesSet] of byYear) {
        const state = await loadYearState(session.accessToken, year);
        const newList = state.names.filter((n) => !namesSet.has(n));
        namesSet.forEach((name) => {
          changes.push({ path: `${yearDir(year)}/${name}`, delete: true });
        });
        if (newList.length) keptYears.set(year, namesSet);
        if (!newList.length) {
          changes.push({ path: listPath(year), delete: true });
          droppedYears.push(year);
          continue;
        }
        changes.push({
          path: listPath(year),
          contentBase64: utf8ToBase64(`${newList.join("\n")}\n`),
        });
      }
      if (droppedYears.length) {
        const root = await getFileIfExists(session.accessToken, rootListPath());
        const rootYearsList = root
          ? parseListText(decodeContent(root)).filter((year) => !droppedYears.includes(year))
          : [];
        changes.push({
          path: rootListPath(),
          contentBase64: utf8ToBase64(rootYearsList.length ? `${rootYearsList.join("\n")}\n` : ""),
        });
      }
      markBusySend();
      await commitFiles(
        session.accessToken,
        changes,
        `Admin: gỡ ${items.length} ảnh hoạt động`
      );
      setStatus(`Đã gỡ ${items.length} ảnh.`);
      selected = new Set();
      await finishBusyAndReload("photo-rail");
      return;
    } catch (error) {
      setStatus(error.message || "Gỡ thất bại.", true);
      setBusy(false);
    }
  }

  function bindOverlay() {
    const input = document.querySelector("[data-admin-file]");
    const libraryBtn = document.querySelector("[data-admin-library-btn]");
    const deleteBtn = document.querySelector("[data-admin-delete-selected]");
    const closeBtn = document.querySelector("[data-admin-close]");
    const overlay = document.querySelector("[data-admin-overlay]");

    if (closeBtn) {
      bindActivate(closeBtn, () => requestAdminClose("admin-photos"), { suppressClickThrough: true });
    }
    if (deleteBtn) bindActivate(deleteBtn, () => removeSelected());
    if (input) {
      input.addEventListener("change", () => {
        if (busy) return;
        const picked = input.files ? Array.from(input.files) : [];
        input.value = "";
        if (picked.length) uploadFiles(picked);
      });
    }
    if (libraryBtn) {
      bindActivate(libraryBtn, () => {
        if (busy || !input || input.disabled) return;
        input.click();
      });
    }
    if (overlay) {
      overlay.addEventListener("dragover", (event) => {
        if (busy) return;
        event.preventDefault();
      });
      overlay.addEventListener("drop", (event) => {
        event.preventDefault();
        if (busy) return;
        if (event.dataTransfer && event.dataTransfer.files) uploadFiles(event.dataTransfer.files);
      });
    }
  }

  function updateNewsListActions() {
    const editing = newsEditIndex !== null;
    const n = newsSelected.size;
    const deleteBtn = document.querySelector("[data-notices-admin-delete]");
    if (deleteBtn) {
      const empty = n === 0;
      deleteBtn.hidden = editing;
      deleteBtn.textContent = `Xóa (${n})`;
      deleteBtn.disabled = busy || empty;
      deleteBtn.classList.toggle("is-empty", empty);
    }
    const editSelectedBtn = document.querySelector("[data-notices-admin-edit-selected]");
    if (editSelectedBtn) {
      const one = n === 1;
      editSelectedBtn.hidden = editing;
      editSelectedBtn.disabled = busy || !one;
      editSelectedBtn.classList.toggle("is-empty", !one);
    }
  }

  /** Ngày d/m/y hợp lệ (lịch thật). */
  function parseNewsDmY(text) {
    const m = String(text || "")
      .trim()
      .match(/^(\d{1,2})\s*\/\s*(\d{1,2})\s*\/\s*(\d{4})$/);
    if (!m) return null;
    const day = Number(m[1]);
    const month = Number(m[2]);
    const year = Number(m[3]);
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    const dt = new Date(year, month - 1, day);
    if (dt.getFullYear() !== year || dt.getMonth() !== month - 1 || dt.getDate() !== day) {
      return null;
    }
    return `${day}/${month}/${year}`;
  }

  function setNewsOverlayTitle(text) {
    const titleEl = document.querySelector(
      "[data-notices-admin-overlay] .admin-overlay__title"
    );
    if (titleEl) titleEl.textContent = text;
  }

  function editSelectedNews() {
    if (busy || newsSelected.size !== 1) return;
    const id = [...newsSelected][0];
    const index = newsItems.findIndex((item) => item && item.id === id);
    if (index < 0) return;
    openNewsEditor(index);
  }

  function todayDmY() {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Ho_Chi_Minh",
      day: "numeric",
      month: "numeric",
      year: "numeric",
    }).formatToParts(new Date());
    const get = (type) => {
      const p = parts.find((x) => x.type === type);
      return p ? p.value : "";
    };
    return `${Number(get("day"))}/${Number(get("month"))}/${get("year")}`;
  }

  /** Hôm nay theo lịch VN, cộng thêm số ngày (qua tháng vẫn đúng). */
  function plusDaysDmY(days) {
    const m = todayDmY().match(/^(\d+)\/(\d+)\/(\d+)$/);
    const dt = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
    dt.setDate(dt.getDate() + Number(days) || 0);
    return `${dt.getDate()}/${dt.getMonth() + 1}/${dt.getFullYear()}`;
  }

  /** Giá trị so sánh ngày d/m/y → số YYYYMMDD; null nếu sai. */
  function newsDateValue(text) {
    const m = String(text || "")
      .trim()
      .match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (!m) return null;
    const day = Number(m[1]);
    const month = Number(m[2]);
    const year = Number(m[3]);
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    const dt = new Date(year, month - 1, day);
    if (dt.getFullYear() !== year || dt.getMonth() !== month - 1 || dt.getDate() !== day) {
      return null;
    }
    return year * 10000 + month * 100 + day;
  }

  /** Hết hạn = sau ngày expires (ngày hết hạn vẫn còn hạn). */
  function isNewsItemExpired(item) {
    const exp = newsDateValue(item && item.expires);
    const today = newsDateValue(todayDmY());
    if (exp == null || today == null) return true;
    return exp < today;
  }

  function allocateNewsId() {
    const id = String(newsNextId);
    newsNextId += 1;
    return id;
  }

  /** Tiêu đề tin/bài: tối đa 90 ký tự (kể cả khoảng trắng). */
  const TITLE_MAX_CHARS = 90;

  /**
   * Dòng «Dư N ký tự» — N = số ký tự **lố** so với mốc 90.
   * Chưa lố → ẩn (n=0). Lố → hiện đỏ; Lưu bị chặn.
   */
  function bindTitleRemainHint(input, remainEl, max) {
    if (!input || !remainEl) return;
    const limit = Number(max) > 0 ? Number(max) : TITLE_MAX_CHARS;
    const sync = () => {
      const over = Math.max(0, String(input.value || "").length - limit);
      if (over > 0) {
        remainEl.hidden = false;
        remainEl.textContent = `Dư ${over} ký tự`;
        remainEl.classList.add("is-over");
      } else {
        remainEl.hidden = true;
        remainEl.textContent = "";
        remainEl.classList.remove("is-over");
      }
    };
    input.addEventListener("input", sync);
    input.addEventListener("change", sync);
    sync();
  }
  window.MintBindTitleRemain = bindTitleRemainHint;

  function adminPlainMultilineText(value) {
    if (typeof window.MintPlainMultiline === "function") {
      return window.MintPlainMultiline(value);
    }
    return String(value || "")
      .replace(/^\uFEFF/, "")
      .replace(/\r\n/g, "\n")
      .replace(/\r/g, "\n");
  }

  /** Ô một dòng (tiêu đề, ô lịch): không nhận Enter / xuống dòng dán vào. */
  function bindAdminSingleLineInput(input) {
    if (!input || input.dataset.adminSingleLineBound === "1") return;
    input.dataset.adminSingleLineBound = "1";
    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter") event.preventDefault();
    });
    input.addEventListener("input", () => {
      const value = input.value;
      if (/[\r\n]/.test(value)) input.value = value.replace(/[\r\n]+/g, " ");
    });
  }

  /** Textarea admin: plain text, Enter = xuống dòng (mặc định HTML). */
  function bindAdminPlainTextInForm(root) {
    if (!root) return;
    root.querySelectorAll('input[name="title"], input[data-title-max], input[data-essay-field="title"]').forEach(
      bindAdminSingleLineInput
    );
    root
      .querySelectorAll("[data-schedule-cell-row], [data-schedule-time]")
      .forEach(bindAdminSingleLineInput);
    root.querySelectorAll("textarea").forEach((textarea) => {
      textarea.setAttribute("wrap", "soft");
    });
  }
  window.MintBindAdminPlainText = bindAdminPlainTextInForm;

  function nextIdFromItems(items, hint) {
    let max = 0;
    (items || []).forEach((item) => {
      const n = Number(item && item.id);
      if (Number.isFinite(n) && Number.isInteger(n) && n > max) max = n;
    });
    const fromHint = Number(hint);
    if (Number.isFinite(fromHint) && Number.isInteger(fromHint) && fromHint > max + 1) {
      return fromHint;
    }
    return max + 1;
  }

  function normalizeNewsItem(raw) {
    if (!raw || typeof raw !== "object") return null;
    const title = String(raw.title || "").trim();
    const body = adminPlainMultilineText(raw.body);
    const id = String(raw.id || "").trim();
    if (!id || (!title && !body)) return null;
    const item = {
      id,
      title: title || id,
      date: String(raw.date || raw.posted || "").trim() || todayDmY(),
      expires: String(raw.expires || "").trim(),
      body,
    };
    const color = String(raw.color || "").trim().toUpperCase();
    if (color === "G" || color === "P" || color === "O") item.color = color;
    return item;
  }

  async function loadNewsItems(token) {
    const file = await getFileIfExists(token, NEWS_JSON_PATH);
    if (!file) {
      newsItems = [];
      newsNextId = 1;
      return;
    }
    try {
      const raw = JSON.parse(decodeContent(file));
      const rows = Array.isArray(raw) ? raw : Array.isArray(raw && raw.items) ? raw.items : [];
      newsItems = rows.map(normalizeNewsItem).filter(Boolean);
      newsNextId = nextIdFromItems(newsItems, raw && !Array.isArray(raw) ? raw.nextId : null);
    } catch (error) {
      throw new Error("Không đọc được thông báo.json");
    }
  }

  function newsFootMode() {
    const listFoot = document.querySelector("[data-notices-admin-foot-list]");
    const formFoot = document.querySelector("[data-notices-admin-foot-form]");
    const editing = newsEditIndex !== null;
    if (listFoot) listFoot.hidden = editing;
    if (formFoot) formFoot.hidden = !editing;
    updateNewsListActions();
  }

  function renderNewsList() {
    const body = document.querySelector("[data-notices-admin-body]");
    if (!body) return;
    setNewsOverlayTitle("Quản lý thông báo");
    body.replaceChildren();
    if (!newsItems.length) {
      const empty = document.createElement("p");
      empty.className = "admin-overlay__muted";
      empty.textContent = "Chưa có thông báo.";
      body.append(empty);
      newsFootMode();
      focusAdminClose("[data-notices-admin-close]");
      return;
    }
    const list = document.createElement("div");
    list.className = "notices-admin-list";
    newsItems.forEach((item) => {
      /* label = tap cả hàng giống chọn ảnh. */
      const row = document.createElement("label");
      row.className = "notices-admin-row";
      row.setAttribute("data-notices-admin-row", item.id);
      const check = document.createElement("input");
      check.type = "checkbox";
      check.checked = newsSelected.has(item.id);
      check.disabled = busy;
      check.setAttribute("aria-label", `Chọn ${item.title}`);
      check.addEventListener("change", () => {
        if (check.checked) newsSelected.add(item.id);
        else newsSelected.delete(item.id);
        row.classList.toggle("is-selected", check.checked);
        updateNewsListActions();
      });
      const main = document.createElement("span");
      main.className = "notices-admin-row__main";
      const title = document.createElement("span");
      title.className = "notices-admin-row__title";
      title.textContent = item.title;
      const dates = document.createElement("span");
      dates.className = "notices-admin-row__meta";
      const expiresText = item.expires || "—";
      const expiredTag = item.expires && isNewsItemExpired(item) ? " (hết hạn)" : "";
      dates.textContent = `${item.date} – ${expiresText}${expiredTag}`;
      const kind = document.createElement("span");
      kind.className = "notices-admin-row__kind";
      const color = String(item.color || "").toUpperCase();
      if (color === "G" || color === "P" || color === "O") {
        kind.append(document.createTextNode("Sự kiện"));
        const swatch = document.createElement("span");
        swatch.className = `notices-admin-row__swatch notices-admin-row__swatch--${color.toLowerCase()}`;
        swatch.setAttribute("aria-hidden", "true");
        kind.append(swatch);
      } else {
        kind.textContent = "Thông báo thường";
      }
      main.append(title, dates, kind);
      row.classList.toggle("is-selected", check.checked);
      row.append(check, main);
      list.append(row);
    });
    body.append(list);
    newsFootMode();
    focusAdminClose("[data-notices-admin-close]");
  }

  function openNewsEditor(index) {
    if (busy) return;
    if (index !== -1 && (!newsItems[index] || index < 0)) return;
    newsEditIndex = index;
    newsSelected = new Set();
    setStatus("");
    const body = document.querySelector("[data-notices-admin-body]");
    if (!body) return;
    const isNew = index === -1;
    const item = isNew
      ? {
          id: "",
          title: "",
          date: todayDmY(),
          expires: plusDaysDmY(30),
          body: "Nội dung thông báo.",
          color: "",
        }
      : { ...newsItems[index] };
    setNewsOverlayTitle(isNew ? "Thêm thông báo" : "Sửa thông báo");
    body.replaceChildren();
    const form = document.createElement("form");
    form.className = "notices-admin-form";
    form.setAttribute("data-notices-admin-form", "1");
    form.setAttribute("data-notices-admin-mode", isNew ? "add" : "edit");
    const colorVal =
      item.color === "G" || item.color === "P" || item.color === "O" ? item.color : "";
    const creamOn = colorVal === "";
    const gOn = colorVal === "G";
    const pOn = colorVal === "P";
    const oOn = colorVal === "O";
    form.innerHTML = `
      <label class="notices-admin-form__field">
        <span>Tiêu đề</span>
        <input type="text" name="title" autocomplete="off" data-title-max="90">
        <span class="notices-admin-form__title-remain" data-title-remain aria-live="polite"></span>
      </label>
      <label class="notices-admin-form__field">
        <span>Ngày đăng (d/m/y)</span>
        <input type="text" name="date" inputmode="text" placeholder="20/11/2026" autocomplete="off">
      </label>
      <label class="notices-admin-form__field">
        <span>Ngày hết hạn (d/m/y)</span>
        <input type="text" name="expires" inputmode="text" placeholder="26/11/2026" autocomplete="off">
      </label>
      <fieldset class="notices-admin-form__field notices-admin-form__colors">
        <legend>Loại thông báo</legend>
        <div class="notices-admin-form__color-cols">
          <div class="notices-admin-form__color-block">
            <p class="notices-admin-form__color-caption">Thường</p>
            <div class="notices-admin-form__color-row" role="radiogroup" aria-label="Thường">
              <label class="notices-admin-form__swatch-label">
                <input type="radio" name="color" value="" ${creamOn ? "checked" : ""}>
                <span class="notices-admin-form__swatch notices-admin-form__swatch--cream" aria-hidden="true"></span>
                <span class="sr-only">Thường</span>
              </label>
            </div>
          </div>
          <div class="notices-admin-form__color-block">
            <p class="notices-admin-form__color-caption">Sự kiện</p>
            <div class="notices-admin-form__color-row" role="radiogroup" aria-label="Sự kiện">
              <label class="notices-admin-form__swatch-label">
                <input type="radio" name="color" value="G" ${gOn ? "checked" : ""}>
                <span class="notices-admin-form__swatch notices-admin-form__swatch--g" aria-hidden="true"></span>
                <span class="sr-only">Xanh</span>
              </label>
              <label class="notices-admin-form__swatch-label">
                <input type="radio" name="color" value="P" ${pOn ? "checked" : ""}>
                <span class="notices-admin-form__swatch notices-admin-form__swatch--p" aria-hidden="true"></span>
                <span class="sr-only">Tím</span>
              </label>
              <label class="notices-admin-form__swatch-label">
                <input type="radio" name="color" value="O" ${oOn ? "checked" : ""}>
                <span class="notices-admin-form__swatch notices-admin-form__swatch--o" aria-hidden="true"></span>
                <span class="sr-only">Cam</span>
              </label>
            </div>
          </div>
        </div>
      </fieldset>
      <label class="notices-admin-form__field">
        <span>Nội dung</span>
        <textarea name="body" rows="12" maxlength="20000" spellcheck="true"></textarea>
      </label>
    `;
    form.title.value = item.title || "";
    form.date.value = item.date || todayDmY();
    form.expires.value = item.expires || "";
    form.body.value = item.body || "";
    bindTitleRemainHint(form.title, form.querySelector("[data-title-remain]"));
    bindAdminPlainTextInForm(form);
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      saveNewsEditor();
    });
    body.append(form);
    newsFootMode();
    newsEditorBaseline = newsEditorSnapshot();
    focusAdminClose("[data-notices-admin-close]");
  }

  function newsEditorSnapshot() {
    const form = document.querySelector("[data-notices-admin-form]");
    if (!form) return "";
    const colorEl = form.querySelector('input[name="color"]:checked');
    return JSON.stringify({
      title: String(form.title.value || ""),
      date: String(form.date.value || ""),
      expires: String(form.expires.value || ""),
      color: colorEl ? String(colorEl.value || "") : "",
      body: String(form.body.value || ""),
    });
  }

  function newsIsDirty() {
    if (newsEditIndex === null) return false;
    if (!document.querySelector("[data-notices-admin-form]")) return false;
    return newsEditorSnapshot() !== newsEditorBaseline;
  }

  function readNewsForm() {
    const form = document.querySelector("[data-notices-admin-form]");
    if (!form) return null;
    const title = String(form.title.value || "").trim();
    const dateRaw = String(form.date.value || "").trim();
    const expiresRaw = String(form.expires.value || "").trim();
    const colorEl = form.querySelector('input[name="color"]:checked');
    const body = adminPlainMultilineText(form.body.value);
    const errors = [];
    let focusEl = null;
    if (!title) {
      errors.push("Thiếu tiêu đề");
      focusEl = form.title;
    } else if (String(form.title.value || "").length > TITLE_MAX_CHARS) {
      errors.push(`Tiêu đề tối đa ${TITLE_MAX_CHARS} ký tự.`);
      focusEl = form.title;
    }
    const date = parseNewsDmY(dateRaw);
    if (!date) {
      if (!errors.includes("Ngày không hợp lệ.")) errors.push("Ngày không hợp lệ.");
      if (!focusEl) focusEl = form.date;
    }
    const expires = parseNewsDmY(expiresRaw);
    if (!expires) {
      if (!errors.includes("Ngày không hợp lệ.")) errors.push("Ngày không hợp lệ.");
      if (!focusEl) focusEl = form.expires;
    }
    if (date && expires) {
      const dateVal = newsDateValue(date);
      const expiresVal = newsDateValue(expires);
      if (dateVal == null || expiresVal == null || expiresVal <= dateVal) {
        errors.push("Ngày hết hạn phải sau ngày đăng");
        if (!focusEl) focusEl = form.expires;
      }
    }
    if (!colorEl) {
      errors.push("Chọn loại thông báo.");
    }
    if (errors.length) {
      window.alert(errors.join("\n"));
      if (focusEl) focusEl.focus();
      return null;
    }
    const prevId =
      newsEditIndex !== null && newsEditIndex >= 0 && newsItems[newsEditIndex]
        ? newsItems[newsEditIndex].id
        : "";
    const id = newsEditIndex === -1 || !prevId ? allocateNewsId() : prevId;
    const item = { id, title, date, expires, body };
    const color = String(colorEl.value || "")
      .trim()
      .toUpperCase();
    if (color === "G" || color === "P" || color === "O") item.color = color;
    return item;
  }

  async function persistNewsItems(token, message) {
    if (!busy) await beginBusyCheck();
    passBusyCheck();
    try {
      const payload = { nextId: newsNextId, items: newsItems };
      const jsonText = `${JSON.stringify(payload, null, 2)}\n`;
      markBusySend();
      setStatus(useCfData() ? "Đang lưu thông báo lên host…" : "Đang commit thông báo…");
      await commitFiles(token, [{ path: NEWS_JSON_PATH, contentBase64: utf8ToBase64(jsonText) }], message);
      const pagesOk = await waitDraftKvMatch(
        [{ url: newsPublicUrl(), next: jsonText }],
        useCfData() ? "Đã lưu." : "Đã commit."
      );
      if (!pagesOk) {
        setBusy(false);
        return false;
      }
      await finishBusyAndReload("notices");
      return true;
    } catch (error) {
      const msg = String((error && error.message) || "Lưu thất bại.");
      setStatus(
        /fast.?forward/i.test(msg)
          ? "GitHub bận cập nhật nhánh — thử lại lần nữa."
          : msg,
        true
      );
      setBusy(false);
      return false;
    }
  }

  async function saveNewsEditor() {
    const session = readSession();
    if (!session || !session.canWrite || busy) return;
    const item = readNewsForm();
    if (!item) return;
    await beginBusyCheck();
    const wasNew = newsEditIndex === -1;
    const editIndex = newsEditIndex;
    if (wasNew) newsItems.unshift(item);
    else if (editIndex >= 0) newsItems[editIndex] = item;
    else return;
    newsEditIndex = null;
    newsSelected = new Set();
    const ok = await persistNewsItems(
      session.accessToken,
      wasNew
        ? `Admin: thêm thông báo «${item.title}»`
        : `Admin: sửa thông báo «${item.title}»`
    );
    if (ok) {
      setStatus("");
      renderNewsList();
    } else {
      await loadNewsItems(session.accessToken).catch(() => {});
      renderNewsList();
    }
  }

  async function addNewsItem() {
    if (busy) return;
    openNewsEditor(-1);
  }

  async function deleteSelectedNews() {
    const session = readSession();
    if (!session || !session.canWrite || busy) return;
    if (!newsSelected.size) return;
    const n = newsSelected.size;
    if (!window.confirm(`Xóa ${n} thông báo đã chọn?`)) return;
    if (!newsSelected.size) return;
    await beginBusyCheck();
    newsItems = newsItems.filter((item) => !newsSelected.has(item.id));
    newsSelected = new Set();
    const ok = await persistNewsItems(session.accessToken, `Admin: xóa ${n} thông báo`);
    if (ok) {
      setStatus("");
      renderNewsList();
    } else {
      await loadNewsItems(session.accessToken).catch(() => {});
      renderNewsList();
    }
  }

  async function openNewsManage() {
    const session = readSession();
    if (!session || !session.canWrite || busy) return;
    if (typeof window.closeSiteNav === "function") window.closeSiteNav();
    if (!softCloseOthersFor("admin-news")) return;
    newsManageOpen = true;
    newsSelected = new Set();
    newsEditIndex = null;
    activeBusySteps = NEWS_BUSY_STEPS;
    openAdminCluster("admin-news", "[data-notices-admin-overlay]");
    updateChrome(session);
    placeAdminShell();
    setStatus("");
    const body = document.querySelector("[data-notices-admin-body]");
    if (body) body.innerHTML = `<p class="admin-overlay__muted">Đang tải thông báo…</p>`;
    try {
      await loadNewsItems(session.accessToken);
      renderNewsList();
    } catch (error) {
      if (body) {
        body.innerHTML = `<p class="admin-overlay__muted is-error">Không tải được: ${
          error.message || "lỗi"
        }</p>`;
      }
      setStatus(error.message || "Không mở được quản lý thông báo.", true);
    }
    pushAdminWindow("admin-news", "[data-notices-admin-overlay]", "[data-notices-admin-close]", {
      isDirty: newsIsDirty,
      confirmMessage: window.MintAdminEditInOverlay
        ? window.MintAdminEditInOverlay.DEFAULT_DISCARD_MSG
        : "Có thay đổi chưa lưu. Đóng và bỏ thay đổi?",
      onClose: () => onNewsOverlayClose(),
    });
  }

  function bindNewsOverlay() {
    const closeBtn = document.querySelector("[data-notices-admin-close]");
    const addBtn = document.querySelector("[data-notices-admin-add]");
    const editSelectedBtn = document.querySelector("[data-notices-admin-edit-selected]");
    const deleteBtn = document.querySelector("[data-notices-admin-delete]");
    const saveBtn = document.querySelector("[data-notices-admin-save]");
    if (closeBtn) {
      bindActivate(closeBtn, () => requestAdminClose("admin-news"), { suppressClickThrough: true });
    }
    if (addBtn) bindActivate(addBtn, () => addNewsItem());
    if (editSelectedBtn) bindActivate(editSelectedBtn, () => editSelectedNews());
    if (deleteBtn) bindActivate(deleteBtn, () => deleteSelectedNews());
    if (saveBtn) bindActivate(saveBtn, () => saveNewsEditor());
  }

  function adminParseCsv(text) {
    const rows = [];
    let row = [];
    let cell = "";
    let quoted = false;
    for (let i = 0; i < text.length; i += 1) {
      const char = text[i];
      if (quoted) {
        if (char === '"') {
          if (text[i + 1] === '"') {
            cell += '"';
            i += 1;
          } else {
            quoted = false;
          }
        } else {
          cell += char;
        }
      } else if (char === '"') {
        quoted = true;
      } else if (char === ",") {
        row.push(cell);
        cell = "";
      } else if (char === "\n") {
        row.push(cell);
        rows.push(row);
        row = [];
        cell = "";
      } else if (char !== "\r") {
        cell += char;
      }
    }
    if (cell.length || row.length) {
      row.push(cell);
      rows.push(row);
    }
    return rows.filter((line) => line.some((value) => String(value || "").trim()));
  }

  function csvEscapeCell(value) {
    const s = String(value ?? "");
    if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  }

  /** Cùng quy luật trang: hàng ca theo nhãn cố định; giá trị ô tự do. */
  function isScheduleClassCells(label) {
    const name = String(label || "").trim();
    if (/^lớp\s*(sáng|chiều|tối)$/i.test(name)) return false;
    return /^(sáng|chiều|tối)$/i.test(name);
  }

  function emptyScheduleData() {
    return {
      headers: [...SCHEDULE_DEFAULT_HEADERS],
      classes: [
        {
          label: "Sáng",
          cells: SCHEDULE_DEFAULT_HEADERS.map(() => SCHEDULE_DEFAULT_TEACHER),
        },
        {
          label: "Chiều",
          cells: SCHEDULE_DEFAULT_HEADERS.map((_, i) =>
            i === 2 || i === 4 || i === 5 ? "off" : SCHEDULE_DEFAULT_TEACHER
          ),
        },
      ],
      notes: [
        { label: "Lớp sáng", value: "7g15 đến 8g15" },
        { label: "Lớp chiều", value: "17g45 đến 18g45" },
      ],
    };
  }

  /** Ca cũ «Tối» → «Chiều» (đồng bộ với Lớp chiều). Chỉnh bởi Grok Bot (Coder) — 25/11/2026 11:03, GMT+7. */
  function normalizeScheduleClassLabel(label) {
    return /^tối$/i.test(String(label || "").trim()) ? "Chiều" : label;
  }

  function parseScheduleData(rows) {
    if (!rows || !rows.length) return emptyScheduleData();
    const headers = rows[0].slice(1).map((cell) => String(cell || "").trim());
    while (headers.length < SCHEDULE_DEFAULT_HEADERS.length) {
      headers.push(SCHEDULE_DEFAULT_HEADERS[headers.length] || `Cột ${headers.length + 1}`);
    }
    const classes = [];
    const notes = [];
    rows.slice(1).forEach((line) => {
      const label = String(line[0] || "").trim();
      if (!label) return;
      const cells = headers.map((_, index) => String(line[index + 1] || "").trim());
      if (isScheduleClassCells(label)) {
        classes.push({ label: normalizeScheduleClassLabel(label), cells });
        return;
      }
      const parts = [label, ...cells].filter(Boolean);
      for (let i = 0; i < parts.length; i += 2) {
        notes.push({ label: parts[i], value: parts[i + 1] || "" });
      }
    });
    if (!classes.length && !notes.length) return emptyScheduleData();
    return { headers, classes, notes };
  }

  function serializeScheduleData(data) {
    const headers = (data.headers || []).map((h) => String(h || "").trim()).filter(Boolean);
    const cols = headers.length ? headers : [...SCHEDULE_DEFAULT_HEADERS];
    const lines = [];
    lines.push(["Lớp", ...cols].map(csvEscapeCell).join(","));
    (data.classes || []).forEach((row) => {
      const label = String(row.label || "").trim() || "Ca";
      const cells = cols.map((_, i) => {
        const raw = String((row.cells && row.cells[i]) || "").trim();
        return raw || "off";
      });
      lines.push([label, ...cells].map(csvEscapeCell).join(","));
    });
    (data.notes || []).forEach((note) => {
      const label = String(note.label || "").trim();
      const value = String(note.value || "").trim();
      if (!label && !value) return;
      const rest = Array(Math.max(0, cols.length - 1)).fill("");
      lines.push([label || "Ghi chú", value, ...rest].map(csvEscapeCell).join(","));
    });
    return `${lines.join("\n")}\n`;
  }

  /** Nhãn ghi chú giờ học mà admin được sửa (format lịch cố định). Chỉnh bởi Grok Bot (Coder) — 25/11/2026 10:57, GMT+7. */
  const SCHEDULE_TIME_NOTES = [
    { key: "morning", label: "Lớp sáng", match: /^lớp\s*sáng$/i, placeholder: "7g15 đến 8g15" },
    { key: "evening", label: "Lớp chiều", match: /^lớp\s*chiều$/i, placeholder: "17g45 đến 18g45" },
  ];

  /** Bảo đảm có đủ note Lớp sáng / Lớp chiều (data cũ thiếu → thêm, giữ thứ tự cũ). */
  function ensureScheduleTimeNotes(data) {
    SCHEDULE_TIME_NOTES.forEach((spec) => {
      const found = data.notes.some((note) => spec.match.test(String(note.label || "").trim()));
      if (!found) data.notes.push({ label: spec.label, value: "" });
    });
    return data;
  }

  function scheduleTimeNoteIndex(notes, spec) {
    return notes.findIndex((note) => spec.match.test(String(note.label || "").trim()));
  }

  /** Format cố định: chỉ đọc ô ngày (theo ca) + giờ Lớp sáng / Lớp chiều; giữ nguyên cột, ca, ghi chú khác. Chỉnh bởi Grok Bot (Coder) — 25/11/2026 10:57, GMT+7. */
  function readScheduleFormIntoData() {
    const form = document.querySelector("[data-schedule-admin-form]");
    if (!form || !scheduleData) return null;
    const { headers } = scheduleData;
    const classes = scheduleData.classes.map((row, rowIndex) => ({
      label: row.label,
      cells: headers.map((_, i) => {
        const input = form.querySelector(
          `[data-schedule-cell-row="${rowIndex}"][data-schedule-cell-col="${i}"]`
        );
        if (!input) return row.cells[i] || "off";
        return String(input.value || "").trim() || "off";
      }),
    }));
    const notes = scheduleData.notes.map((note) => ({ ...note }));
    SCHEDULE_TIME_NOTES.forEach((spec) => {
      const input = form.querySelector(`[data-schedule-time="${spec.key}"]`);
      const index = scheduleTimeNoteIndex(notes, spec);
      if (!input || index < 0) return;
      notes[index].value = String(input.value || "").trim();
    });
    return { headers: [...headers], classes, notes };
  }

  /** Giá trị form hiện tại (để so dirty). */
  function scheduleFormSnapshot() {
    const form = document.querySelector("[data-schedule-admin-form]");
    if (!form) return "";
    return JSON.stringify(
      [...form.querySelectorAll("[data-schedule-cell-row], [data-schedule-time]")].map((el) =>
        String(el.value || "").trim()
      )
    );
  }


  function updateScheduleSaveState() {
    const saveBtn = document.querySelector("[data-schedule-admin-save]");
    if (!saveBtn) return;
    const form = document.querySelector("[data-schedule-admin-form]");
    const dirty = Boolean(form && scheduleData && scheduleFormSnapshot() !== scheduleBaseline);
    saveBtn.disabled = busy || !dirty;
    saveBtn.classList.toggle("is-empty", !dirty);
  }

  async function loadScheduleData(token) {
    const file = await getFileIfExists(token, SCHEDULE_CSV_PATH);
    if (!file) {
      scheduleData = emptyScheduleData();
      return;
    }
    scheduleData = ensureScheduleTimeNotes(parseScheduleData(adminParseCsv(decodeContent(file))));
  }

  function renderScheduleEditor() {
    const body = document.querySelector("[data-schedule-admin-body]");
    if (!body || !scheduleData) return;
    const { headers, classes, notes } = scheduleData;
    body.replaceChildren();
    const form = document.createElement("form");
    form.className = "schedule-admin-form";
    form.setAttribute("data-schedule-admin-form", "1");
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      saveScheduleEditor();
    });
    form.addEventListener("input", () => updateScheduleSaveState());

    const dayBlock = document.createElement("div");
    dayBlock.className = "schedule-admin-block";
    dayBlock.innerHTML = `<h3 class="schedule-admin-block__title">Lịch học và giáo viên</h3>`;
    const dayGrid = document.createElement("div");
    dayGrid.className = "schedule-admin-days";
    headers.forEach((header, col) => {
      const day = document.createElement("div");
      day.className = "schedule-admin-day";
      const title = document.createElement("p");
      title.className = "schedule-admin-day__title";
      title.textContent = header || `Cột ${col + 1}`;
      day.append(title);
      classes.forEach((row, rowIndex) => {
        const field = document.createElement("label");
        field.className = "notices-admin-form__field schedule-admin-day__field";
        const span = document.createElement("span");
        span.textContent = row.label;
        const input = document.createElement("input");
        input.type = "text";
        input.setAttribute("data-schedule-cell-row", String(rowIndex));
        input.setAttribute("data-schedule-cell-col", String(col));
        input.value = row.cells[col] || "off";
        input.autocomplete = "off";
        input.maxLength = 60;
        input.disabled = busy;
        field.append(span, input);
        day.append(field);
      });
      dayGrid.append(day);
    });
    dayBlock.append(dayGrid);
    form.append(dayBlock);

    const timeBlock = document.createElement("div");
    timeBlock.className = "schedule-admin-block";
    timeBlock.innerHTML = `<h3 class="schedule-admin-block__title">Giờ học</h3>`;
    const timeGrid = document.createElement("div");
    timeGrid.className = "schedule-admin-times";
    SCHEDULE_TIME_NOTES.forEach((spec) => {
      const index = scheduleTimeNoteIndex(notes, spec);
      const note = index >= 0 ? notes[index] : { label: spec.label, value: "" };
      const field = document.createElement("label");
      field.className = "notices-admin-form__field";
      const span = document.createElement("span");
      span.textContent = note.label || spec.label;
      const input = document.createElement("input");
      input.type = "text";
      input.setAttribute("data-schedule-time", spec.key);
      input.value = note.value || "";
      input.autocomplete = "off";
      input.maxLength = 120;
      input.placeholder = spec.placeholder;
      input.disabled = busy;
      field.append(span, input);
      timeGrid.append(field);
    });
    timeBlock.append(timeGrid);
    form.append(timeBlock);

    bindAdminPlainTextInForm(form);
    body.append(form);
    scheduleBaseline = scheduleFormSnapshot();
    updateScheduleSaveState();
    focusAdminClose("[data-schedule-admin-close]");
  }

  async function persistScheduleData(token, message) {
    if (!busy) await beginBusyCheck();
    passBusyCheck();
    try {
      const csvText = serializeScheduleData(scheduleData);
      markBusySend();
      setStatus(useCfData() ? "Đang lưu lịch học lên host…" : "Đang commit lịch học…");
      await commitFiles(
        token,
        [{ path: SCHEDULE_CSV_PATH, contentBase64: utf8ToBase64(csvText) }],
        message
      );
      const pagesOk = await waitDraftKvMatch(
        [{ url: schedulePublicUrl(), next: csvText }],
        useCfData() ? "Đã lưu." : "Đã commit."
      );
      if (!pagesOk) {
        setBusy(false);
        return false;
      }
      await finishBusyAndReload("schedule");
      return true;
    } catch (error) {
      const msg = String((error && error.message) || "Lưu thất bại.");
      setStatus(
        /fast.?forward/i.test(msg)
          ? "GitHub bận cập nhật nhánh — thử lại lần nữa."
          : msg,
        true
      );
      setBusy(false);
      return false;
    }
  }

  async function saveScheduleEditor() {
    const session = readSession();
    if (!session || !session.canWrite || busy) return;
    if (scheduleFormSnapshot() === scheduleBaseline) return;
    const next = readScheduleFormIntoData();
    if (!next) return;
    await beginBusyCheck();
    scheduleData = next;
    const ok = await persistScheduleData(session.accessToken, "Admin: cập nhật lịch học");
    if (ok) {
      setStatus("");
      renderScheduleEditor();
    } else {
      await loadScheduleData(session.accessToken).catch(() => {});
      renderScheduleEditor();
    }
  }

  async function openScheduleManage() {
    const session = readSession();
    if (!session || !session.canWrite || busy) return;
    if (typeof window.closeSiteNav === "function") window.closeSiteNav();
    if (!softCloseOthersFor("admin-schedule")) return;
    scheduleManageOpen = true;
    scheduleData = null;
    activeBusySteps = SCHEDULE_BUSY_STEPS;
    openAdminCluster("admin-schedule", "[data-schedule-admin-overlay]");
    updateChrome(session);
    placeAdminShell();
    setStatus("");
    const body = document.querySelector("[data-schedule-admin-body]");
    if (body) {
      body.innerHTML = `<p class="admin-overlay__muted">Đang tải lịch học…</p>`;
    }
    try {
      await loadScheduleData(session.accessToken);
      renderScheduleEditor();
    } catch (error) {
      if (body) {
        body.innerHTML = `<p class="admin-overlay__muted is-error">Không tải được: ${
          error.message || "lỗi"
        }</p>`;
      }
      setStatus(error.message || "Không mở được quản lý lịch học.", true);
    }
    pushAdminWindow(
      "admin-schedule",
      "[data-schedule-admin-overlay]",
      "[data-schedule-admin-close]",
      {
        isDirty: scheduleIsDirty,
        confirmMessage: "Có thay đổi chưa lưu. Đóng và bỏ thay đổi?",
        onClose: () => closeScheduleManageToMain(),
      }
    );
  }

  function closeScheduleManageToMain() {
    if (busy) return;
    softCloseScheduleOverlay();
  }

  function scheduleIsDirty() {
    const form = document.querySelector("[data-schedule-admin-form]");
    return Boolean(form && scheduleData && scheduleFormSnapshot() !== scheduleBaseline);
  }

  function bindScheduleOverlay() {
    const closeBtn = document.querySelector("[data-schedule-admin-close]");
    const saveBtn = document.querySelector("[data-schedule-admin-save]");
    if (closeBtn) {
      bindActivate(closeBtn, () => requestAdminClose("admin-schedule"), { suppressClickThrough: true });
    }
    if (saveBtn) bindActivate(saveBtn, () => saveScheduleEditor());
  }

  function normalizeLetterKind(raw) {
    /* Chỉ dòng đầu — dòng sau có thể là stamp buộc Pages đổi. */
    const t = String(raw || "")
      .replace(/^\uFEFF/, "")
      .split(/\r?\n/)[0]
      .trim()
      .toLowerCase();
    if (t === "about" || t === "về chúng tôi" || t === "ve chung toi") return "about";
    return "message";
  }

  /** Luôn đổi bytes `_active.txt` mỗi lần Lưu (tránh poll kẹt khi nội dung giống cũ). */
  function letterActiveOut(kind) {
    return `${kind === "about" ? "about" : "message"}\n# ${Date.now()}\n`;
  }

  function letterPathForKind(kind) {
    return LETTER_FILES[kind === "about" ? "about" : "message"];
  }

  function letterLabelForKind(kind) {
    return kind === "about" ? "Về chúng tôi" : "Thông điệp";
  }

  function letterPublicUrl(kind) {
    if (useCfData()) {
      const k = (kind || letterKind) === "about" ? "about" : "message";
      return `${dataApiBase()}/intro/${k}`;
    }
    return pathPublicUrl(letterPathForKind(kind || letterKind));
  }

  function letterActivePublicUrl() {
    if (useCfData()) return `${dataApiBase()}/intro/active`;
    return pathPublicUrl(LETTER_ACTIVE_PATH);
  }

  function syncLetterDraftFromForm() {
    const form = document.querySelector("[data-intro-admin-form]");
    if (!form || !form.body) return;
    letterTexts[letterKind] = adminPlainMultilineText(form.body.value);
  }

  function letterFormSnapshot(kind) {
    const k = kind || letterKind;
    return adminPlainMultilineText(letterTexts[k]);
  }

  function letterInkValue(value) {
    return value === "black" || value === "mint" ? value : "white";
  }

  function letterEdgeValue(value) {
    return value === "border" || value === "none" || value === "blur" ? value : "blur";
  }

  function syncLetterMediaFromForm() {
    const form = document.querySelector("[data-intro-admin-form]");
    if (!form) return;
    const bg = form.querySelector('input[name="letter-bg"]');
    const portrait = form.querySelector('input[name="letter-portrait"]');
    const ink = form.querySelector('input[name="letter-ink"]:checked');
    const edge = form.querySelector('input[name="letter-edge"]:checked');
    if (bg) letterMedia.background = bg.checked;
    if (portrait) letterMedia.portrait = portrait.checked;
    if (ink) letterMedia.ink = letterInkValue(ink.value);
    if (edge) letterMedia.edge = letterEdgeValue(edge.value);
  }

  function letterSlotHasImage(slot) {
    return Boolean(letterMediaPending[slot]) || letterMediaFileReady[slot] === true;
  }

  /** Tick bật mà không còn file và chưa chọn ảnh thì bỏ tick. */
  function reconcileLetterMediaTicks() {
    if (letterMedia.background && !letterSlotHasImage("background")) letterMedia.background = false;
    if (letterMedia.portrait && !letterSlotHasImage("portrait")) letterMedia.portrait = false;
  }

  /** Chụp lựa chọn khi ô còn bật. Busy tắt input trước, đọc lại dễ mất tick. */
  function captureLetterSave() {
    syncLetterDraftFromForm();
    syncLetterMediaFromForm();
    reconcileLetterMediaTicks();
    return {
      background: letterMedia.background === true && letterSlotHasImage("background"),
      portrait: letterMedia.portrait === true && letterSlotHasImage("portrait"),
      ink: letterInkValue(letterMedia.ink),
      edge: letterEdgeValue(letterMedia.edge),
      pendingBg: letterMediaPending.background,
      pendingPortrait: letterMediaPending.portrait,
      aboutText: letterFormSnapshot("about"),
      messageText: letterFormSnapshot("message"),
      activeKind: letterKind,
    };
  }

  function letterMediaIsDirty() {
    syncLetterMediaFromForm();
    return (
      letterMedia.background !== letterMediaBaseline.background ||
      letterMedia.portrait !== letterMediaBaseline.portrait ||
      letterMedia.ink !== letterMediaBaseline.ink ||
      letterEdgeValue(letterMedia.edge) !== letterEdgeValue(letterMediaBaseline.edge) ||
      Boolean(letterMediaPending.background) ||
      Boolean(letterMediaPending.portrait)
    );
  }

  function letterIsDirty() {
    syncLetterDraftFromForm();
    const aboutDirty =
      letterFormSnapshot("about") !== letterBaselines.about;
    const messageDirty =
      letterFormSnapshot("message") !== letterBaselines.message;
    const activeDirty = letterKind !== letterActiveBaseline;
    return aboutDirty || messageDirty || activeDirty || letterMediaIsDirty();
  }

  function updateLetterSaveState() {
    const saveBtn = document.querySelector("[data-intro-admin-save]");
    if (!saveBtn) return;
    const form = document.querySelector("[data-intro-admin-form]");
    if (form && form.body) {
      letterTexts[letterKind] = adminPlainMultilineText(form.body.value);
    }
    const dirty = letterIsDirty();
    saveBtn.disabled = busy || !dirty;
    saveBtn.classList.toggle("is-empty", !dirty);
  }

  async function loadLetterKindText(token, kind) {
    const path = letterPathForKind(kind);
    const file = await getFileIfExists(token, path);
    if (!file) {
      letterTexts[kind] = "";
      letterBaselines[kind] = "";
      return;
    }
    const text = adminPlainMultilineText(decodeContent(file));
    letterTexts[kind] = text;
    letterBaselines[kind] = text;
  }

  async function loadLetterActive(token) {
    const file = await getFileIfExists(token, LETTER_ACTIVE_PATH);
    if (!file) {
      letterActiveBaseline = "about";
      return;
    }
    letterActiveBaseline = normalizeLetterKind(decodeContent(file));
  }

  async function loadLetterData(token) {
    await loadLetterKindText(token, "about");
    await loadLetterKindText(token, "message");
    await loadLetterActive(token);
  }

  async function loadLetterMedia() {
    let data = null;
    try {
      if (window.MintDataApi && typeof window.MintDataApi.introMedia === "function") {
        data = await window.MintDataApi.introMedia();
      } else {
        const res = await fetch(`${dataApiBase()}/intro/media?t=${Date.now()}`, {
          method: "GET",
          cache: "no-store",
          headers: adminDraftHeaders(),
        });
        if (res.ok) data = await res.json();
      }
    } catch (error) {
      data = null;
    }
    const norm =
      window.MintIntroMedia && typeof window.MintIntroMedia.flagsFromApi === "function"
        ? window.MintIntroMedia.flagsFromApi(data)
        : {
            background: Boolean(data && data.background === true),
            portrait: !data || data.portrait !== false,
            ink: data && (data.ink === "black" || data.ink === "mint") ? data.ink : "white",
            edge: data && (data.edge === "border" || data.edge === "none") ? data.edge : "blur",
          };
    letterMedia = { ...norm };
    letterMediaBaseline = { ...norm };
    letterMediaPending.background = null;
    letterMediaPending.portrait = null;
    letterMediaStage.background += 1;
    letterMediaStage.portrait += 1;
    if (window.MintDataApi && typeof window.MintDataApi.ensureDraftTicket === "function") {
      await window.MintDataApi.ensureDraftTicket().catch(() => {});
    }
    letterMediaFileReady.background = await letterMediaHeadOk("letter-bg.webp");
    letterMediaFileReady.portrait = await letterMediaHeadOk("portrait.webp");
    reconcileLetterMediaTicks();
  }

  async function letterMediaHeadOk(name) {
    if (!window.MintDataApi || typeof window.MintDataApi.mediaIntroUrl !== "function") return false;
    const url = window.MintDataApi.mediaIntroUrl(name);
    if (!url) return false;
    try {
      const res = await fetch(url, {
        method: "HEAD",
        cache: "no-store",
        headers: adminDraftHeaders(),
      });
      return res.ok;
    } catch (error) {
      return false;
    }
  }

  function applyLetterMediaPreview() {
    if (!window.MintIntroMedia || typeof window.MintIntroMedia.preview !== "function") return;
    const bg = letterMediaPending.background;
    const portrait = letterMediaPending.portrait;
    window.MintIntroMedia.preview({
      background: letterMedia.background,
      portrait: letterMedia.portrait,
      ink: letterMedia.ink,
      edge: letterEdgeValue(letterMedia.edge),
      backgroundBlob: bg ? new Blob([bg.encoded.bytes], { type: bg.encoded.type }) : null,
      portraitBlob: portrait ? new Blob([portrait.encoded.bytes], { type: portrait.encoded.type }) : null,
    });
  }

  async function fileToLetterWebpBytes(file, slot) {
    const img = await loadImageFromFile(file);
    const w0 = img.naturalWidth || img.width;
    const h0 = img.naturalHeight || img.height;
    if (!(h0 >= w0)) {
      const error = new Error("Chỉ nhận ảnh đứng.");
      error.code = "not-portrait";
      throw error;
    }
    const edge = slot === "portrait" ? LETTER_PORTRAIT_EDGE : LETTER_BG_EDGE;
    if (slot !== "portrait" && window.MintImageEncode && window.MintImageEncode.prepareRaster) {
      return window.MintImageEncode.prepareRaster(file, edge, {
        keepAnimatedGif: true,
        quality: WEBP_QUALITY,
      });
    }
    const scale = Math.min(1, edge / Math.max(w0, h0));
    const w = Math.max(1, Math.round(w0 * scale));
    const h = Math.max(1, Math.round(h0 * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0, w, h);
    const out = await window.MintImageEncode.encodeCanvas(canvas, WEBP_QUALITY);
    canvas.width = 0;
    canvas.height = 0;
    return out;
  }

  function ensureLetterImageInput() {
    const overlay = document.querySelector("[data-intro-admin-overlay]");
    if (!overlay) return null;
    let input = overlay.querySelector("[data-intro-admin-file]");
    if (!input) {
      input = document.createElement("input");
      input.type = "file";
      input.accept = "image/*";
      input.tabIndex = -1;
      input.setAttribute("aria-hidden", "true");
      input.setAttribute("data-intro-admin-file", "");
      /* Không dùng attribute hidden / parent ẩn hay form bị disable — iOS hay bỏ change. */
      input.style.cssText =
        "position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;pointer-events:none";
      overlay.append(input);
      input.addEventListener("change", () => {
        const chosen = input.files && input.files[0];
        const slot = letterPickSlot;
        input.value = "";
        if (chosen) stageLetterImage(chosen, slot);
      });
    }
    return input;
  }

  function tickLetterMediaSlot(slot) {
    const form = document.querySelector("[data-intro-admin-form]");
    const box = form && form.querySelector(slot === "portrait" ? 'input[name="letter-portrait"]' : 'input[name="letter-bg"]');
    if (box) box.checked = true;
    letterMedia[slot === "portrait" ? "portrait" : "background"] = true;
  }

  function openLetterImagePicker(slot) {
    const input = ensureLetterImageInput();
    if (!input) {
      window.alert("Không mở được chọn ảnh — F5 rồi thử lại.");
      return;
    }
    letterPickSlot = slot === "portrait" ? "portrait" : "background";
    input.value = "";
    input.click();
  }

  function onLetterMediaCheck(input) {
    if (busy || !input) return;
    const slot = input.name === "letter-portrait" ? "portrait" : "background";
    if (input.checked && !letterSlotHasImage(slot)) {
      input.checked = false;
      letterMedia[slot] = false;
      updateLetterSaveState();
      applyLetterMediaPreview();
      openLetterImagePicker(slot);
      return;
    }
    syncLetterMediaFromForm();
    updateLetterSaveState();
    applyLetterMediaPreview();
  }

  async function stageLetterImage(file, slot) {
    if (slot !== "background" && slot !== "portrait") return;
    if (!file) return;
    if (isHeicLike(file) || !isAcceptableImageFile(file)) {
      window.alert("Ảnh sai định dạng.");
      return;
    }
    const stageId = ++letterMediaStage[slot];
    letterEncodeBusy += 1;
    try {
      const encoded = await runImageEncode(() => fileToLetterWebpBytes(file, slot));
      if (stageId !== letterMediaStage[slot]) return;
      letterMediaPending[slot] = { file, encoded };
      tickLetterMediaSlot(slot);
      updateLetterSaveState();
      applyLetterMediaPreview();
      setStatus("");
    } catch (error) {
      if (stageId !== letterMediaStage[slot]) return;
      window.alert(
        error && error.code === "not-portrait"
          ? "Chỉ nhận ảnh đứng."
          : (error && error.message) || "Không xử lý được ảnh."
      );
    } finally {
      letterEncodeBusy = Math.max(0, letterEncodeBusy - 1);
    }
  }

  async function saveLetterMediaFiles(token, snap) {
    const shot = snap || captureLetterSave();
    const flagsDirty =
      shot.background !== letterMediaBaseline.background ||
      shot.portrait !== letterMediaBaseline.portrait ||
      shot.ink !== letterMediaBaseline.ink ||
      letterEdgeValue(shot.edge) !== letterEdgeValue(letterMediaBaseline.edge);
    const pendingBg = shot.pendingBg;
    const pendingPortrait = shot.pendingPortrait;
    if (!flagsDirty && !pendingBg && !pendingPortrait) return false;
    markBusySend();
    const uploads = [
      { pending: pendingBg, name: "letter-bg.webp", label: "ảnh nền", slot: "background" },
      { pending: pendingPortrait, name: "portrait.webp", label: "portrait", slot: "portrait" },
    ];
    for (const item of uploads) {
      if (!item.pending) continue;
      setStatus(`Đang lưu ${item.label}…`);
      try {
        await putMediaBytes(
          `/media/intro/${encodeURIComponent(item.name)}`,
          item.pending.encoded.bytes,
          item.pending.encoded.type,
          token
        );
      } catch (error) {
        throw new Error(`Không lưu được ${item.label}: ${humanAdminError(error)}`);
      }
      letterMediaPending[item.slot] = null;
      letterMediaFileReady[item.slot] = true;
    }
    const mediaBody = {
      background: shot.background === true,
      portrait: shot.portrait === true,
      ink: letterInkValue(shot.ink),
      edge: letterEdgeValue(shot.edge),
    };
    try {
      await adminApi("/intro/media", {
        method: "PUT",
        token,
        body: mediaBody,
      });
    } catch (error) {
      throw new Error(`Không lưu được tick ảnh: ${(error && error.message) || "lỗi mạng"}`);
    }
    letterMedia.background = mediaBody.background;
    letterMedia.portrait = mediaBody.portrait;
    letterMedia.ink = mediaBody.ink;
    letterMedia.edge = mediaBody.edge;
    letterMediaBaseline = { ...mediaBody };
    letterMediaPending.background = null;
    letterMediaPending.portrait = null;
    return true;
  }

  function renderLetterEditor() {
    const body = document.querySelector("[data-intro-admin-body]");
    if (!body) return;
    body.replaceChildren();
    const form = document.createElement("form");
    form.className = "notices-admin-form intro-admin-form";
    form.setAttribute("data-intro-admin-form", "1");
    const aboutOn = letterKind === "about";
    form.innerHTML = `
      <fieldset class="notices-admin-form__field intro-admin-form__kinds">
        <legend class="sr-only">Nội dung và ảnh ô thư</legend>
        <div class="intro-admin-form__head">
          <label class="intro-admin-form__choice">
            <input type="radio" name="letter-kind" value="about" ${aboutOn ? "checked" : ""}>
            <span>Về chúng tôi</span>
          </label>
          <label class="intro-admin-form__choice">
            <input type="checkbox" name="letter-bg" ${letterMedia.background ? "checked" : ""}>
            <span>Ảnh nền</span>
          </label>
          <button type="button" class="admin__btn admin__btn--clay" data-intro-admin-pick="background">Chọn ảnh</button>
          <label class="intro-admin-form__choice">
            <input type="radio" name="letter-kind" value="message" ${aboutOn ? "" : "checked"}>
            <span>Thông điệp</span>
          </label>
          <label class="intro-admin-form__choice">
            <input type="checkbox" name="letter-portrait" ${letterMedia.portrait ? "checked" : ""}>
            <span>Portrait</span>
          </label>
          <button type="button" class="admin__btn admin__btn--clay" data-intro-admin-pick="portrait">Chọn ảnh</button>
        </div>
      </fieldset>
      <fieldset class="notices-admin-form__field">
        <legend class="notices-admin-form__label">Viền ảnh portrait</legend>
        <div class="notices-admin-form__color-row" role="radiogroup" aria-label="Viền ảnh portrait">
          <label class="notices-admin-form__color"><input type="radio" name="letter-edge" value="border" ${letterEdgeValue(letterMedia.edge) === "border" ? "checked" : ""}><span>Viền</span></label>
          <label class="notices-admin-form__color"><input type="radio" name="letter-edge" value="none" ${letterEdgeValue(letterMedia.edge) === "none" ? "checked" : ""}><span>Không viền</span></label>
          <label class="notices-admin-form__color"><input type="radio" name="letter-edge" value="blur" ${letterEdgeValue(letterMedia.edge) === "blur" ? "checked" : ""}><span>Mờ</span></label>
        </div>
      </fieldset>
      <fieldset class="notices-admin-form__field">
        <legend class="notices-admin-form__label">Màu chữ</legend>
        <div class="notices-admin-form__color-row" role="radiogroup" aria-label="Màu chữ">
          <label class="notices-admin-form__color"><input type="radio" name="letter-ink" value="black" ${letterMedia.ink === "black" ? "checked" : ""}><span>Đen</span></label>
          <label class="notices-admin-form__color"><input type="radio" name="letter-ink" value="white" ${letterMedia.ink === "black" || letterMedia.ink === "mint" ? "" : "checked"}><span>Trắng</span></label>
          <label class="notices-admin-form__color"><input type="radio" name="letter-ink" value="mint" ${letterMedia.ink === "mint" ? "checked" : ""}><span>Xanh</span></label>
        </div>
      </fieldset>
      <label class="notices-admin-form__field intro-admin-form__body">
        <span class="sr-only">Nội dung file</span>
        <textarea name="body" rows="18" maxlength="50000" spellcheck="true"></textarea>
      </label>
    `;
    form.body.value = letterTexts[letterKind] || "";
    form.querySelectorAll('input[name="letter-kind"]').forEach((input) => {
      input.addEventListener("change", () => {
        if (!input.checked || busy) return;
        syncLetterDraftFromForm();
        letterKind = input.value === "about" ? "about" : "message";
        form.body.value = letterTexts[letterKind] || "";
        updateLetterSaveState();
        setStatus("");
      });
    });
    form.querySelectorAll('input[name="letter-bg"], input[name="letter-portrait"]').forEach((input) => {
      input.addEventListener("change", () => onLetterMediaCheck(input));
    });
    form.querySelectorAll('input[name="letter-ink"], input[name="letter-edge"]').forEach((input) => {
      input.addEventListener("change", () => {
        if (busy) return;
        syncLetterMediaFromForm();
        updateLetterSaveState();
        applyLetterMediaPreview();
      });
    });
    form.querySelectorAll("[data-intro-admin-pick]").forEach((pick) => {
      bindActivate(pick, () => {
        if (busy) return;
        const slot = pick.getAttribute("data-intro-admin-pick");
        openLetterImagePicker(slot === "portrait" ? "portrait" : "background");
      });
    });
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      saveLetterEditor();
    });
    bindAdminPlainTextInForm(form);
    form.addEventListener("input", () => updateLetterSaveState());
    body.append(form);
    updateLetterSaveState();
    focusAdminClose("[data-intro-admin-close]");
  }

  function letterTextOut(kind) {
    const text = letterFormSnapshot(kind);
    return text.endsWith("\n") ? text : `${text}\n`;
  }

  /** Luôn commit cả hai txt + `_active.txt` (checkbox = active). */
  async function persistLetterData(token, activeKind, snap) {
    const shot = snap || captureLetterSave();
    const activeUrl = letterActivePublicUrl();
    const nextAbout = shot.aboutText.endsWith("\n") ? shot.aboutText : `${shot.aboutText}\n`;
    const nextMessage = shot.messageText.endsWith("\n") ? shot.messageText : `${shot.messageText}\n`;
    const nextActive = letterActiveOut(activeKind);
    const textDirty =
      shot.aboutText !== letterBaselines.about ||
      shot.messageText !== letterBaselines.message ||
      shot.activeKind !== letterActiveBaseline;
    if (!busy) await beginBusyCheck(BUSY_STEPS_SEND);
    try {
      /* Ảnh R2 ghi xong là đọc được. Tick, màu, viền và chữ nằm KV: chờ nháp khớp. */
      const mediaSaved = await saveLetterMediaFiles(token, shot);
      if (!textDirty) {
        if (mediaSaved) {
          const mediaOk = await waitDraftKvMatch(
            [
              {
                url: introMediaPublicUrl(),
                match: (text) =>
                  introMediaDraftMatches(text, {
                    background: shot.background === true,
                    portrait: shot.portrait === true,
                    ink: letterInkValue(shot.ink),
                    edge: letterEdgeValue(shot.edge),
                  }),
              },
            ],
            "Đã lưu."
          );
          if (!mediaOk) {
            setBusy(false);
            return false;
          }
        }
        await finishBusyAndReload("intro");
        return true;
      }
      const files = [
        {
          path: letterPathForKind("about"),
          contentBase64: utf8ToBase64(nextAbout),
        },
        {
          path: letterPathForKind("message"),
          contentBase64: utf8ToBase64(nextMessage),
        },
        {
          path: LETTER_ACTIVE_PATH,
          contentBase64: utf8ToBase64(nextActive),
        },
      ];
      markBusySend();
      setStatus(
        useCfData()
          ? "Đang lưu giới thiệu lên host…"
          : "Đang commit giới thiệu (cả hai file + active)…"
      );
      await commitFiles(
        token,
        files,
        `Admin: giới thiệu — active ${letterLabelForKind(activeKind)}`
      );
      const kvChecks = [
        { url: letterPublicUrl("about"), next: nextAbout },
        { url: letterPublicUrl("message"), next: nextMessage },
        { url: activeUrl, next: nextActive },
      ];
      if (mediaSaved) {
        kvChecks.push({
          url: introMediaPublicUrl(),
          match: (text) =>
            introMediaDraftMatches(text, {
              background: shot.background === true,
              portrait: shot.portrait === true,
              ink: letterInkValue(shot.ink),
              edge: letterEdgeValue(shot.edge),
            }),
        });
      }
      const pagesOk = await waitDraftKvMatch(
        kvChecks,
        useCfData() ? "Đã lưu." : "Đã commit."
      );
      if (!pagesOk) {
        setBusy(false);
        return false;
      }
      await finishBusyAndReload("intro");
      return true;
    } catch (error) {
      const msg = String((error && error.message) || "Lưu thất bại.");
      setStatus(
        /fast.?forward/i.test(msg)
          ? "GitHub bận cập nhật nhánh — thử lại lần nữa."
          : msg,
        true
      );
      setBusy(false);
      return false;
    }
  }

  async function saveLetterEditor() {
    const session = readSession();
    if (!session || !session.canWrite || busy) return;
    if (letterEncodeBusy > 0) return;
    const shot = captureLetterSave();
    if (
      shot.background === letterMediaBaseline.background &&
      shot.portrait === letterMediaBaseline.portrait &&
      shot.ink === letterMediaBaseline.ink &&
      letterEdgeValue(shot.edge) === letterEdgeValue(letterMediaBaseline.edge) &&
      !shot.pendingBg &&
      !shot.pendingPortrait &&
      shot.aboutText === letterBaselines.about &&
      shot.messageText === letterBaselines.message &&
      shot.activeKind === letterActiveBaseline
    ) {
      return;
    }
    if (!String(shot.aboutText || "").trim() || !String(shot.messageText || "").trim()) {
      window.alert("Thiếu nội dung.");
      return;
    }
    const textDirty =
      shot.aboutText !== letterBaselines.about ||
      shot.messageText !== letterBaselines.message ||
      shot.activeKind !== letterActiveBaseline;
    await beginBusyCheck(BUSY_STEPS_SEND);
    const ok = await persistLetterData(session.accessToken, shot.activeKind, shot);
    if (ok) {
      setStatus("");
      letterBaselines.about = shot.aboutText;
      letterBaselines.message = shot.messageText;
      letterActiveBaseline = shot.activeKind;
      renderLetterEditor();
    } else {
      await loadLetterData(session.accessToken).catch(() => {});
      letterKind = letterActiveBaseline;
      renderLetterEditor();
    }
  }

  function renderHomeAppearanceEditor() {
    const body = document.querySelector("[data-hero-admin-body]");
    if (!body) return;
    const a = normalizeAppearance(appearanceDraft);
    body.replaceChildren();
    const form = document.createElement("form");
    form.className = "notices-admin-form home-appearance-form";
    form.setAttribute("data-hero-admin-form", "1");
    form.innerHTML = `
      <fieldset class="notices-admin-form__field">
        <legend class="notices-admin-form__label">Ảnh nền hero</legend>
        <div class="home-appearance-form__hero-picks">
          <button type="button" class="admin__btn admin__btn--clay" data-hero-admin-pick="landscape">Ảnh ngang</button>
          <p class="admin-overlay__muted home-appearance-form__hero-hint" data-hero-admin-file-hint="landscape"></p>
          <button type="button" class="admin__btn admin__btn--clay" data-hero-admin-pick="portrait">Ảnh dọc</button>
          <p class="admin-overlay__muted home-appearance-form__hero-hint" data-hero-admin-file-hint="portrait"></p>
        </div>
        <input type="file" accept="image/*" hidden data-hero-admin-file>
      </fieldset>
      <fieldset class="notices-admin-form__field">
        <legend class="notices-admin-form__label">Logo</legend>
        <div class="notices-admin-form__color-row" role="radiogroup" aria-label="Màu logo">
          <label class="notices-admin-form__color"><input type="radio" name="home-logo" value="black" ${a.logo === "black" ? "checked" : ""}><span>Đen</span></label>
          <label class="notices-admin-form__color"><input type="radio" name="home-logo" value="white" ${a.logo === "white" ? "checked" : ""}><span>Trắng</span></label>
          <label class="notices-admin-form__color"><input type="radio" name="home-logo" value="mint" ${a.logo === "mint" ? "checked" : ""}><span>Xanh</span></label>
        </div>
      </fieldset>
      <fieldset class="notices-admin-form__field">
        <legend class="notices-admin-form__label">Chữ menu (header lớn)</legend>
        <div class="notices-admin-form__color-row" role="radiogroup" aria-label="Màu menu">
          <label class="notices-admin-form__color"><input type="radio" name="home-nav" value="black" ${a.nav === "black" ? "checked" : ""}><span>Đen</span></label>
          <label class="notices-admin-form__color"><input type="radio" name="home-nav" value="white" ${a.nav === "white" ? "checked" : ""}><span>Trắng</span></label>
          <label class="notices-admin-form__color"><input type="radio" name="home-nav" value="mint" ${a.nav === "mint" ? "checked" : ""}><span>Xanh</span></label>
        </div>
      </fieldset>
      <fieldset class="notices-admin-form__field">
        <legend class="notices-admin-form__label">Slogan (center)</legend>
        <div class="notices-admin-form__color-row" role="radiogroup" aria-label="Màu slogan">
          <label class="notices-admin-form__color"><input type="radio" name="home-slogan" value="black" ${a.slogan === "black" ? "checked" : ""}><span>Đen</span></label>
          <label class="notices-admin-form__color"><input type="radio" name="home-slogan" value="white" ${a.slogan === "white" ? "checked" : ""}><span>Trắng</span></label>
          <label class="notices-admin-form__color"><input type="radio" name="home-slogan" value="mint" ${a.slogan === "mint" ? "checked" : ""}><span>Xanh</span></label>
        </div>
      </fieldset>
    `;
    body.append(form);
    form.addEventListener("change", () => updateHomeAppearanceSaveState());
    const fileInput = form.querySelector("[data-hero-admin-file]");
    form.querySelectorAll("[data-hero-admin-pick]").forEach((pick) => {
      bindActivate(pick, () => {
        if (busy || !fileInput) return;
        const slot = pick.getAttribute("data-hero-admin-pick");
        heroPickSlot = slot === "portrait" ? "portrait" : "landscape";
        fileInput.click();
      });
    });
    if (fileInput) {
      fileInput.addEventListener("change", () => {
        const chosen = fileInput.files && fileInput.files[0];
        const slot = heroPickSlot;
        fileInput.value = "";
        if (chosen) stageHeroPendingFile(chosen, slot);
      });
    }
    updateHeroPickUi();
    updateHomeAppearanceSaveState();
  }

  async function saveHomeAppearance() {
    const session = readSession();
    if (!session || !session.canWrite || busy) return;
    syncAppearanceDraftFromForm();
    const colorsDirty = appearanceIsDirty();
    const heroSlots = ["landscape", "portrait"].filter((slot) => heroPending[slot]);
    const heroDirty = heroSlots.length > 0;
    if (!colorsDirty && !heroDirty) return;
    const needsEncode = heroSlots.some((slot) => heroPending[slot] && !heroPending[slot].encoded);
    if (typeof window.closeSiteNav === "function") window.closeSiteNav();
    const heroBusySteps = colorsDirty
      ? needsEncode
        ? BUSY_STEPS
        : BUSY_STEPS_SEND
      : needsEncode
        ? BUSY_STEPS_PREP
        : BUSY_STEPS_COMMIT;
    await beginBusyCheck(heroBusySteps);
    const heroDirtySaved = heroDirty;
    let appearanceWarn = "";
    try {
      /* Một lần Chuyển cho ảnh ngang, ảnh dọc và màu. Chờ một lần. Hoàn thành chỉ ở cuối. */
      for (const slot of heroSlots) await ensureHeroEncoded(slot);
      markBusySend();
      const heroUrls = [];
      for (const slot of heroSlots) {
        const url = await persistHeroWebpFromFile(slot, session.accessToken);
        if (url) heroUrls.push({ slot, url });
      }
      let appearanceUrl = "";
      if (colorsDirty) {
        try {
          const next = normalizeAppearance(appearanceDraft);
          await adminApi("/site/appearance", {
            method: "PUT",
            token: session.accessToken,
            body: next,
          });
          Object.assign(appearanceBaseline, next);
          Object.assign(appearanceDraft, { ...next });
          appearanceUrl = appearancePublicUrl();
        } catch (error) {
          appearanceWarn = appearanceSaveErrorMessage(error);
          if (!heroDirtySaved) throw error;
        }
      }
      for (const item of heroUrls) {
        if (window.MintHeroImage && typeof window.MintHeroImage.applyFromApi === "function") {
          await window.MintHeroImage.applyFromApi(item.slot);
        }
      }
      if (appearanceUrl) {
        try {
          await confirmCfKvReady(appearanceUrl, normalizeAppearance(appearanceDraft));
        } catch (error) {
          appearanceWarn = appearanceSaveErrorMessage(error);
          if (!heroDirtySaved) throw error;
        }
      }
      if (heroDirtySaved) {
        if (appearanceWarn) setStatus(appearanceWarn, true);
        else setStatus("");
        await finishBusyAndReload("home");
        return;
      }
      await finishHomeAppearanceSave();
    } catch (error) {
      const msg = /media\/hero|ảnh hero/i.test(String(error && error.message))
        ? error.message || "Không lưu được ảnh hero."
        : appearanceSaveErrorMessage(error);
      setStatus(msg, true);
      setBusy(false);
      if (session) updateChrome(session);
    }
  }

  async function openHomeManage() {
    const session = readSession();
    if (!session || !session.canWrite || busy) return;
    if (typeof window.closeSiteNav === "function") window.closeSiteNav();
    if (!softCloseOthersFor("admin-home")) return;
    resetHeroPending();
    homeManageOpen = true;
    activeBusySteps = BUSY_STEPS;
    openAdminCluster("admin-home", "[data-hero-admin-overlay]");
    updateChrome(session);
    placeAdminShell();
    setStatus("");
    const body = document.querySelector("[data-hero-admin-body]");
    if (body) body.innerHTML = `<p class="admin-overlay__muted">Đang tải…</p>`;
    try {
      await loadAppearanceData();
      renderHomeAppearanceEditor();
    } catch (error) {
      if (body) {
        body.innerHTML = `<p class="admin-overlay__muted is-error">${error.message || "Không tải được."}</p>`;
      }
      setStatus(error.message || "Không mở được quản lý ảnh nền.", true);
    }
    pushAdminWindow("admin-home", "[data-hero-admin-overlay]", "[data-hero-admin-close]", {
      isDirty: homeManageIsDirty,
      confirmMessage: "Có thay đổi chưa lưu. Đóng và bỏ thay đổi?",
      onClose: () => closeHomeManageToMain(),
    });
  }

  function closeHomeManageToMain() {
    if (busy) return;
    stackRemove("admin-home");
    softCloseHomeOverlay();
    const session = readSession();
    if (session) updateChrome(session);
  }

  function bindHomeOverlay() {
    const closeBtn = document.querySelector("[data-hero-admin-close]");
    const saveBtn = document.querySelector("[data-hero-admin-save]");
    if (closeBtn) {
      bindActivate(closeBtn, () => requestAdminClose("admin-home"), { suppressClickThrough: true });
    }
    if (saveBtn) bindActivate(saveBtn, () => saveHomeAppearance());
  }

  async function openLetterManage() {
    const session = readSession();
    if (!session || !session.canWrite || busy) return;
    if (typeof window.closeSiteNav === "function") window.closeSiteNav();
    if (!softCloseOthersFor("admin-letter")) return;
    letterManageOpen = true;
    activeBusySteps = LETTER_BUSY_STEPS;
    openAdminCluster("admin-letter", "[data-intro-admin-overlay]");
    updateChrome(session);
    placeAdminShell();
    setStatus("");
    const body = document.querySelector("[data-intro-admin-body]");
    if (body) {
      body.innerHTML = `<p class="admin-overlay__muted">Đang tải…</p>`;
    }
    try {
      await loadLetterData(session.accessToken);
      await loadLetterMedia();
      letterKind = letterActiveBaseline;
      renderLetterEditor();
    } catch (error) {
      if (body) {
        body.innerHTML = `<p class="admin-overlay__muted is-error">${
          error.message || "Không tải được."
        }</p>`;
      }
      setStatus(error.message || "Không mở được quản lý giới thiệu.", true);
    }
    pushAdminWindow("admin-letter", "[data-intro-admin-overlay]", "[data-intro-admin-close]", {
      isDirty: letterIsDirty,
      confirmMessage: "Có thay đổi chưa lưu. Đóng và bỏ thay đổi?",
      onClose: () => closeLetterManageToMain(),
    });
  }

  function closeLetterManageToMain() {
    if (busy) return;
    softCloseLetterOverlay();
  }

  function botPromptFormSnapshot() {
    const form = document.querySelector("[data-bot-admin-form]");
    if (form && form.body) {
      return adminPlainMultilineText(form.body.value);
    }
    return adminPlainMultilineText(botPromptText);
  }

  function botModelFormSnapshot() {
    const form = document.querySelector("[data-bot-admin-form]");
    const raw = form && form.model ? form.model.value : botModelName;
    const text = String(raw || "").trim();
    return text || DEFAULT_GEMINI_MODEL;
  }

  function botModel2FormSnapshot() {
    const form = document.querySelector("[data-bot-admin-form]");
    const raw = form && form.model2 ? form.model2.value : botModel2Name;
    return String(raw || "").trim();
  }

  function botPromptIsDirty() {
    return (
      botPromptFormSnapshot() !== botPromptBaseline ||
      botModelFormSnapshot() !== botModelBaseline ||
      botModel2FormSnapshot() !== botModel2Baseline
    );
  }

  function updateBotPromptSaveState() {
    const saveBtn = document.querySelector("[data-bot-admin-save]");
    if (!saveBtn) return;
    const dirty = botPromptIsDirty();
    saveBtn.disabled = busy || !dirty;
    saveBtn.classList.toggle("is-empty", !dirty);
  }

  async function loadBotPromptData(token) {
    const file = await getFileIfExists(token, BOT_PROMPT_PATH);
    const text = file
      ? adminPlainMultilineText(decodeContent(file))
      : "";
    botPromptText = text;
    botPromptBaseline = text;
    let model = DEFAULT_GEMINI_MODEL;
    if (window.MintDataApi && typeof window.MintDataApi.botModel === "function") {
      const stored = await window.MintDataApi.botModel();
      const normalized = normalizeBotModel(stored);
      if (normalized) model = normalized;
    }
    botModelName = model;
    botModelBaseline = model;
    let model2 = DEFAULT_GEMINI_MODEL_2;
    if (window.MintDataApi && typeof window.MintDataApi.botModel2 === "function") {
      const stored2 = await window.MintDataApi.botModel2();
      if (stored2 != null) model2 = optionalBotModel(stored2);
    }
    botModel2Name = model2;
    botModel2Baseline = model2;
  }

  function renderBotPromptEditor() {
    const body = document.querySelector("[data-bot-admin-body]");
    if (!body) return;
    body.replaceChildren();
    const form = document.createElement("form");
    form.className = "notices-admin-form intro-admin-form";
    form.setAttribute("data-bot-admin-form", "1");
    form.innerHTML = `
      <label class="notices-admin-form__field bot-admin-form__model">
        <span>Mô hình 1</span>
        <input name="model" type="text" autocomplete="off" spellcheck="false" placeholder="${DEFAULT_GEMINI_MODEL}">
      </label>
      <label class="notices-admin-form__field bot-admin-form__model">
        <span>Mô hình 2</span>
        <input name="model2" type="text" autocomplete="off" spellcheck="false" placeholder="${DEFAULT_GEMINI_MODEL_2}">
      </label>
      <label class="notices-admin-form__field intro-admin-form__body">
        <span class="sr-only">Nội dung hướng dẫn</span>
        <textarea name="body" rows="22" spellcheck="true"></textarea>
      </label>
    `;
    form.model.value = botModelName || DEFAULT_GEMINI_MODEL;
    form.model2.value = botModel2Name || "";
    form.body.value = botPromptText || "";
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      saveBotPromptEditor();
    });
    bindAdminPlainTextInForm(form);
    form.addEventListener("input", () => {
      botPromptText = botPromptFormSnapshot();
      botModelName = botModelFormSnapshot();
      botModel2Name = botModel2FormSnapshot();
      updateBotPromptSaveState();
      setStatus("");
    });
    body.append(form);
    updateBotPromptSaveState();
    focusAdminClose("[data-bot-admin-close]");
  }

  async function persistBotPromptData(token) {
    if (!busy) await beginBusyCheck();
    passBusyCheck();
    const publicUrl = botPromptPublicUrl();
    const nextText = botPromptFormSnapshot();
    const nextModel = botModelFormSnapshot();
    const nextModel2 = botModel2FormSnapshot();
    const out = nextText.endsWith("\n") ? nextText : `${nextText}\n`;
    try {
      markBusySend();
      setStatus(useCfData() ? "Đang lưu bot lên host…" : "Đang commit bot…");
      await commitFiles(
        token,
        [{ path: BOT_PROMPT_PATH, contentBase64: utf8ToBase64(out) }],
        "Admin: cập nhật Mint bot"
      );
      await adminApi("/bot/model", {
        method: "PUT",
        token,
        body: nextModel,
        rawText: true,
        contentType: "text/plain; charset=utf-8",
      });
      await adminApi("/bot/model2", {
        method: "PUT",
        token,
        body: nextModel2,
        rawText: true,
        contentType: "text/plain; charset=utf-8",
      });
      const pagesOk = await waitDraftKvMatch(
        [
          { url: publicUrl, next: out },
          {
            url: `${dataApiBase()}/bot/model`,
            match: (text) => String(text || "").trim() === nextModel,
          },
          {
            url: `${dataApiBase()}/bot/model2`,
            match: (text) => String(text || "").trim() === nextModel2,
          },
        ],
        useCfData() ? "Đã lưu." : "Đã commit."
      );
      if (!pagesOk) {
        setBusy(false);
        return false;
      }
      await finishBusyAndReload("contact");
      return true;
    } catch (error) {
      const msg = String((error && error.message) || "Lưu thất bại.");
      setStatus(
        /fast.?forward/i.test(msg)
          ? "GitHub bận cập nhật nhánh — thử lại lần nữa."
          : msg,
        true
      );
      setBusy(false);
      return false;
    }
  }

  async function saveBotPromptEditor() {
    const session = readSession();
    if (!session || !canManageBot(session) || busy) return;
    if (!botPromptIsDirty()) return;
    const model = botModelFormSnapshot();
    const model2 = botModel2FormSnapshot();
    const modelErrors = [];
    if (!normalizeBotModel(model)) modelErrors.push("Tên mô hình không hợp lệ.");
    if (model2 && !optionalBotModel(model2)) modelErrors.push("Tên mô hình không hợp lệ.");
    if (modelErrors.length) {
      window.alert([...new Set(modelErrors)].join("\n"));
      return;
    }
    await beginBusyCheck();
    botPromptText = botPromptFormSnapshot();
    botModelName = model;
    botModel2Name = model2;
    const ok = await persistBotPromptData(session.accessToken);
    if (ok) {
      setStatus("");
      renderBotPromptEditor();
    } else {
      await loadBotPromptData(session.accessToken).catch(() => {});
      renderBotPromptEditor();
    }
  }

  async function openBotPromptManage() {
    const session = readSession();
    if (!session || !canManageBot(session) || busy) return;
    if (typeof window.closeSiteNav === "function") window.closeSiteNav();
    if (!softCloseOthersFor("admin-bot")) return;
    botPromptManageOpen = true;
    activeBusySteps = BOT_PROMPT_BUSY_STEPS;
    openAdminCluster("admin-bot", "[data-bot-admin-overlay]");
    updateChrome(session);
    placeAdminShell();
    setStatus("");
    const body = document.querySelector("[data-bot-admin-body]");
    if (body) {
      body.innerHTML = `<p class="admin-overlay__muted">Đang tải…</p>`;
    }
    try {
      await loadBotPromptData(session.accessToken);
      renderBotPromptEditor();
    } catch (error) {
      if (body) {
        body.innerHTML = `<p class="admin-overlay__muted is-error">Không tải được: ${
          error.message || "lỗi"
        }</p>`;
      }
      setStatus(error.message || "Không mở được quản lý bot.", true);
    }
    pushAdminWindow("admin-bot", "[data-bot-admin-overlay]", "[data-bot-admin-close]", {
      isDirty: botPromptIsDirty,
      confirmMessage: "Có thay đổi chưa lưu. Đóng và bỏ thay đổi?",
      onClose: () => closeBotPromptManageToMain(),
    });
  }

  function closeBotPromptManageToMain() {
    if (busy) return;
    softCloseBotPromptOverlay();
  }

  function bindBotPromptOverlay() {
    const closeBtn = document.querySelector("[data-bot-admin-close]");
    const saveBtn = document.querySelector("[data-bot-admin-save]");
    if (closeBtn) {
      bindActivate(closeBtn, () => requestAdminClose("admin-bot"), { suppressClickThrough: true });
    }
    if (saveBtn) bindActivate(saveBtn, () => saveBotPromptEditor());
  }

  function bindLetterOverlay() {
    const closeBtn = document.querySelector("[data-intro-admin-close]");
    const saveBtn = document.querySelector("[data-intro-admin-save]");
    if (closeBtn) {
      bindActivate(closeBtn, () => requestAdminClose("admin-letter"), { suppressClickThrough: true });
    }
    if (saveBtn) bindActivate(saveBtn, () => saveLetterEditor());
  }

  function ensureShell() {
    if (!document.querySelector("[data-admin-overlay]")) {
      const overlay = document.createElement("div");
      overlay.className = "admin-overlay";
      overlay.hidden = true;
      overlay.setAttribute("data-admin-overlay", "1");
      overlay.setAttribute("role", "dialog");
      overlay.setAttribute("aria-modal", "true");
      overlay.setAttribute("aria-label", "Quản lý ảnh");
      overlay.innerHTML = `
        <button type="button" class="photo-overlay__close" aria-label="Đóng quản lý ảnh" data-admin-close></button>
        <div class="admin-overlay__chrome">
          <div class="admin-overlay__titles">
            <h2 class="admin-overlay__title">Quản lý ảnh</h2>
            <p class="admin-overlay__who" data-admin-overlay-who></p>
          </div>
        </div>
        <div class="admin-overlay__body" data-admin-gallery></div>
        <div class="admin-overlay__foot">
          <button type="button" class="admin__btn admin__btn--primary" data-admin-library-btn>Thêm ảnh</button>
          <button type="button" class="admin__btn admin__btn--danger is-empty" data-admin-delete-selected disabled>Xóa (0)</button>
          <input type="file" data-admin-file accept="image/*,video/mp4,video/quicktime,.mov" multiple hidden>
        </div>
      `;
      /* Cùng popup ảnh: ngoài body → fixed bám viewport (tránh khe --bg). */
      document.documentElement.append(overlay);
    }
    if (!document.querySelector("[data-notices-admin-overlay]")) {
      const overlay = document.createElement("div");
      overlay.className = "admin-overlay notices-admin-overlay";
      overlay.hidden = true;
      overlay.setAttribute("data-notices-admin-overlay", "1");
      overlay.setAttribute("role", "dialog");
      overlay.setAttribute("aria-modal", "true");
      overlay.setAttribute("aria-label", "Quản lý thông báo");
      overlay.innerHTML = `
        <button type="button" class="photo-overlay__close" aria-label="Đóng quản lý thông báo" data-notices-admin-close></button>
        <div class="admin-overlay__chrome">
          <div class="admin-overlay__titles">
            <h2 class="admin-overlay__title">Quản lý thông báo</h2>
            <p class="admin-overlay__who" data-notices-admin-overlay-who></p>
          </div>
        </div>
        <div class="admin-overlay__body" data-notices-admin-body></div>
        <div class="admin-overlay__foot" data-notices-admin-foot-list>
          <button type="button" class="admin__btn admin__btn--primary" data-notices-admin-add>Thêm tin</button>
          <button type="button" class="admin__btn admin__btn--clay is-empty" data-notices-admin-edit-selected disabled>Sửa</button>
          <button type="button" class="admin__btn admin__btn--danger is-empty" data-notices-admin-delete disabled>Xóa (0)</button>
        </div>
        <div class="admin-overlay__foot" data-notices-admin-foot-form hidden>
          <button type="button" class="admin__btn admin__btn--primary" data-notices-admin-save>Lưu</button>
        </div>
      `;
      document.documentElement.append(overlay);
    }
    if (!document.querySelector("[data-schedule-admin-overlay]")) {
      const overlay = document.createElement("div");
      overlay.className = "admin-overlay schedule-admin-overlay";
      overlay.hidden = true;
      overlay.setAttribute("data-schedule-admin-overlay", "1");
      overlay.setAttribute("role", "dialog");
      overlay.setAttribute("aria-modal", "true");
      overlay.setAttribute("aria-label", "Quản lý lịch học");
      overlay.innerHTML = `
        <button type="button" class="photo-overlay__close" aria-label="Đóng quản lý lịch học" data-schedule-admin-close></button>
        <div class="admin-overlay__chrome">
          <div class="admin-overlay__titles">
            <h2 class="admin-overlay__title">Quản lý lịch học</h2>
            <p class="admin-overlay__who" data-schedule-admin-overlay-who></p>
          </div>
        </div>
        <div class="admin-overlay__body" data-schedule-admin-body></div>
        <div class="admin-overlay__foot" data-schedule-admin-foot>
          <button type="button" class="admin__btn admin__btn--primary is-empty" data-schedule-admin-save disabled>Lưu</button>
        </div>
      `;
      document.documentElement.append(overlay);
    }
    if (!document.querySelector("[data-hero-admin-overlay]")) {
      const overlay = document.createElement("div");
      overlay.className = "admin-overlay home-admin-overlay";
      overlay.hidden = true;
      overlay.setAttribute("data-hero-admin-overlay", "1");
      overlay.setAttribute("role", "dialog");
      overlay.setAttribute("aria-modal", "true");
      overlay.setAttribute("aria-label", "Quản lý ảnh nền");
      overlay.innerHTML = `
        <button type="button" class="photo-overlay__close" aria-label="Đóng quản lý ảnh nền" data-hero-admin-close></button>
        <div class="admin-overlay__chrome">
          <div class="admin-overlay__titles">
            <h2 class="admin-overlay__title">Quản lý ảnh nền</h2>
            <p class="admin-overlay__who" data-hero-admin-overlay-who></p>
          </div>
        </div>
        <div class="admin-overlay__body" data-hero-admin-body></div>
        <div class="admin-overlay__foot" data-hero-admin-foot>
          <button type="button" class="admin__btn admin__btn--primary is-empty" data-hero-admin-save disabled>Lưu</button>
        </div>
      `;
      document.documentElement.append(overlay);
    }
    if (!document.querySelector("[data-bot-admin-overlay]")) {
      const overlay = document.createElement("div");
      overlay.className = "admin-overlay bot-admin-overlay";
      overlay.hidden = true;
      overlay.setAttribute("data-bot-admin-overlay", "1");
      overlay.setAttribute("role", "dialog");
      overlay.setAttribute("aria-modal", "true");
      overlay.setAttribute("aria-label", "Quản lý bot");
      overlay.innerHTML = `
        <button type="button" class="photo-overlay__close" aria-label="Đóng quản lý bot" data-bot-admin-close></button>
        <div class="admin-overlay__chrome">
          <div class="admin-overlay__titles">
            <h2 class="admin-overlay__title">Quản lý bot</h2>
            <p class="admin-overlay__who" data-bot-admin-overlay-who></p>
          </div>
        </div>
        <div class="admin-overlay__body" data-bot-admin-body></div>
        <div class="admin-overlay__foot" data-bot-admin-foot>
          <button type="button" class="admin__btn admin__btn--primary is-empty" data-bot-admin-save disabled>Lưu</button>
        </div>
      `;
      document.documentElement.append(overlay);
    }
    if (!document.querySelector("[data-intro-admin-overlay]")) {
      const overlay = document.createElement("div");
      overlay.className = "admin-overlay intro-admin-overlay";
      overlay.hidden = true;
      overlay.setAttribute("data-intro-admin-overlay", "1");
      overlay.setAttribute("role", "dialog");
      overlay.setAttribute("aria-modal", "true");
      overlay.setAttribute("aria-label", "Quản lý giới thiệu");
      overlay.innerHTML = `
        <button type="button" class="photo-overlay__close" aria-label="Đóng quản lý giới thiệu" data-intro-admin-close></button>
        <div class="admin-overlay__chrome">
          <div class="admin-overlay__titles">
            <h2 class="admin-overlay__title">Quản lý giới thiệu</h2>
            <p class="admin-overlay__who" data-intro-admin-overlay-who></p>
          </div>
        </div>
        <div class="admin-overlay__body" data-intro-admin-body></div>
        <div class="admin-overlay__foot" data-intro-admin-foot>
          <button type="button" class="admin__btn admin__btn--primary is-empty" data-intro-admin-save disabled>Lưu</button>
        </div>
      `;
      document.documentElement.append(overlay);
    }
    if (!document.querySelector("[data-admin-busy]")) {
      const busyEl = document.createElement("div");
      busyEl.className = "admin-busy";
      busyEl.hidden = true;
      busyEl.setAttribute("data-admin-busy", "1");
      busyEl.setAttribute("role", "alertdialog");
      busyEl.setAttribute("aria-modal", "true");
      busyEl.setAttribute("aria-label", "Đang xử lý");
      busyEl.innerHTML = `
        <div class="admin-busy__card">
          <p class="admin-busy__title" data-admin-busy-title>Cập nhật trang nháp</p>
          <ol class="admin-busy__steps" data-admin-busy-steps></ol>
        </div>
      `;
      document.documentElement.append(busyEl);
    }
    document.querySelectorAll(".admin-overlay").forEach((el) => {
      if (window.MintPageScrollLock) window.MintPageScrollLock.bindTouchShield(el);
    });
  }

  /**
   * Kết thúc busy bằng bản tóm tắt ngay trong khung busy (thay vòng chờ), có nút Đóng.
   * Busy vẫn bật (khoá sửa / Xuất bản) tới khi bấm Đóng.
   * lines: [{ text, tone }]. (Chỉnh bởi Grok Bot (Coder) — 14/12/2026, bảo trì chạy tay)
   */
  /**
   * Câu hỏi / thông báo kèm nút ngay trong khung busy, thay danh sách bước. Busy vẫn bật tới khi bấm nút.
   * opts: { title, text, note, buttons: [{ label, primary, danger, data, onClick }] }.
   * (Chỉnh bởi Grok Bot (Coder) — 15/12/2026, Bảo trì một overlay)
   */
  function showBusyPrompt(opts) {
    const modal = document.querySelector("[data-admin-busy]");
    if (!modal) return;
    const o = opts || {};
    stopBusyDots();
    stopBusyDoneCount();
    if (!busy) setBusy(true);
    modal.classList.remove("admin-busy--encode");
    removeBusySummary();
    removeBusyPrompt();
    const steps = document.querySelector("[data-admin-busy-steps]");
    if (steps) steps.hidden = true;
    const titleEl = document.querySelector("[data-admin-busy-title]");
    if (titleEl) titleEl.textContent = o.title || busyTitleText;
    const card = modal.querySelector(".admin-busy__card");
    const box = document.createElement("div");
    box.className = "admin-busy__prompt";
    box.setAttribute("data-admin-busy-prompt", "1");
    /* opts.lines: mỗi câu một dòng. (Chỉnh bởi Grok Bot (Coder) — 15/12/2026) */
    const texts = Array.isArray(o.lines) && o.lines.length ? o.lines : o.text ? [o.text] : [];
    for (const t of texts) {
      const p = document.createElement("p");
      p.className = "admin-busy__prompt-text";
      p.textContent = t;
      box.append(p);
    }
    /* opts.bullets: danh sách gạch đầu dòng giữa các câu và ghi chú, như danh sách mục khi Xuất bản. (Chỉnh bởi Grok Bot (Coder) — 15/12/2026) */
    if (Array.isArray(o.bullets) && o.bullets.length) {
      const ul = document.createElement("ul");
      ul.className = "admin-busy__prompt-list";
      for (const t of o.bullets) {
        const li = document.createElement("li");
        li.textContent = String(t);
        ul.append(li);
      }
      box.append(ul);
    }
    /* opts.content: nút DOM tùy ý, ví dụ danh sách checkbox của Reset. opts.danger: khung cảnh báo đỏ.
       (Chỉnh bởi Grok Bot (Coder) — 16/12/2026, Reset) */
    if (o.content && typeof o.content === "object" && o.content.nodeType) box.append(o.content);
    modal.classList.remove(
      "admin-busy--danger",
      "admin-busy--dz-backup",
      "admin-busy--dz-restore",
      "admin-busy--dz-reset"
    );
    const dzTone = o.dzTone || null;
    if (dzTone === "backup") modal.classList.add("admin-busy--dz-backup");
    else if (dzTone === "restore") modal.classList.add("admin-busy--dz-restore");
    else if (dzTone === "reset") modal.classList.add("admin-busy--dz-reset");
    else if (o.danger) modal.classList.add("admin-busy--danger");
    if (o.note) {
      const n = document.createElement("p");
      n.className = "admin-busy__prompt-note";
      n.textContent = o.note;
      box.append(n);
    }
    const foot = document.createElement("div");
    foot.className = "admin-busy__prompt-foot";
    for (const btn of Array.isArray(o.buttons) ? o.buttons : []) {
      const el = document.createElement("button");
      el.type = "button";
      el.className = "admin__btn " + (btn.primary ? "admin__btn--primary" : "admin__btn--cancel");
      if (btn.danger) el.classList.add("admin-busy__danger");
      if (btn.tone) el.classList.add("admin-busy__tone-" + String(btn.tone));
      if (btn.data) el.setAttribute(btn.data, "1");
      el.textContent = btn.label;
      bindActivate(el, btn.onClick, { suppressClickThrough: true });
      foot.append(el);
    }
    if (foot.children.length) box.append(foot);
    if (card) card.append(box);
    modal.hidden = false;
    placeAdminShell();
    const focusBtn =
      foot.querySelector("[data-dz-no]") ||
      foot.querySelector("[data-dz-cancel]") ||
      foot.querySelector("[data-dz-close]") ||
      foot.querySelector(".admin__btn--cancel") ||
      foot.querySelector("button");
    if (focusBtn) focusBtn.focus({ preventScroll: true });
  }

  function removeBusyPrompt() {
    document.querySelectorAll("[data-admin-busy-prompt]").forEach((el) => el.remove());
    const dm = document.querySelector("[data-admin-busy]");
    if (dm) {
      dm.classList.remove(
        "admin-busy--danger",
        "admin-busy--dz-backup",
        "admin-busy--dz-restore",
        "admin-busy--dz-reset"
      );
    }
  }

  /** Đóng khung busy từ bên ngoài, ví dụ Hủy trong câu hỏi Bảo trì. */
  function closeBusy() {
    setBusy(false);
  }

  function showBusySummary(title, lines, opts) {
    const modal = document.querySelector("[data-admin-busy]");
    if (!modal) return;
    stopBusyDots();
    stopBusyDoneCount();
    if (!busy) setBusy(true);
    const titleEl = document.querySelector("[data-admin-busy-title]");
    const steps = document.querySelector("[data-admin-busy-steps]");
    modal.classList.remove("admin-busy--encode");
    /* Có bước lỗi: giữ danh sách bước để thấy bước nào lỗi. (Chỉnh bởi Grok Bot (Coder) — 16/12/2026) */
    if (steps) steps.hidden = busyErrorIndex < 0;
    if (titleEl) {
      titleEl.textContent = title || "Hoàn thành";
      /* opts.titleTone: "error" đỏ, "attention" màu chú ý. (Chỉnh bởi Grok Bot (Coder) — 16/12/2026, kết quả Bảo trì) */
      titleEl.classList.toggle("is-error", Boolean(opts && opts.titleTone === "error"));
      titleEl.classList.toggle("is-attention", Boolean(opts && opts.titleTone === "attention"));
    }
    const card = modal.querySelector(".admin-busy__card");
    removeBusySummary();
    const box = document.createElement("div");
    box.className = "admin-busy__summary";
    box.setAttribute("data-admin-busy-summary", "1");
    /* Kết quả: nhiều dòng thì gạch đầu dòng; chỉ một dòng thì chữ thường, không bullet.
       (Chỉnh bởi Grok Bot (Coder) — 16/12/2026, busy thống nhất) */
    const rows = Array.isArray(lines) ? lines : [];
    if (rows.length <= 1) {
      const line = rows[0];
      const p = document.createElement("p");
      p.className = "admin-busy__summary-text" + (line && line.tone ? " is-" + line.tone : "");
      p.textContent = String((line && line.text) || line || "");
      p.setAttribute("data-admin-busy-summary-single", "1");
      box.append(p);
    } else {
      const ul = document.createElement(opts && opts.ordered ? "ol" : "ul");
      ul.className = "admin-busy__summary-list" + (opts && opts.ordered ? " admin-busy__summary-list--ordered" : "");
      for (const line of rows) {
        const li = document.createElement("li");
        li.textContent = String((line && line.text) || line || "");
        if (line && line.tone) li.className = "is-" + line.tone;
        ul.append(li);
      }
      box.append(ul);
    }
    const foot = document.createElement("div");
    foot.className = "admin-busy__summary-foot";
    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "admin__btn admin__btn--cancel admin-busy__close";
    closeBtn.setAttribute("data-admin-busy-summary-close", "1");
    closeBtn.textContent = "Đóng";
    foot.append(closeBtn);
    /* opts.buttons: nút thêm cạnh Đóng, ví dụ Xuất bản. (Chỉnh bởi Grok Bot (Coder) — 16/12/2026, kết quả Bảo trì) */
    const extraButtons = [];
    for (const btn of opts && Array.isArray(opts.buttons) ? opts.buttons : []) {
      const el = document.createElement("button");
      el.type = "button";
      el.className = "admin__btn " + (btn.primary ? "admin__btn--primary" : "admin__btn--cancel");
      if (btn.data) el.setAttribute(btn.data, "1");
      el.textContent = btn.label;
      foot.append(el);
      extraButtons.push([el, btn]);
    }
    box.append(foot);
    if (card) card.append(box);
    modal.hidden = false;
    placeAdminShell();
    bindActivate(
      closeBtn,
      () => {
        removeBusySummary();
        setBusy(false);
        if (opts && typeof opts.onClose === "function") opts.onClose();
      },
      { suppressClickThrough: true }
    );
    for (const [el, btn] of extraButtons) {
      bindActivate(
        el,
        () => {
          removeBusySummary();
          setBusy(false);
          if (typeof btn.onClick === "function") btn.onClick();
        },
        { suppressClickThrough: true }
      );
    }
    closeBtn.focus({ preventScroll: true });
  }

  /*
   * Kết quả Bảo trì nằm ngay trong khung busy: giữ danh sách bước, đổi tiêu đề, thêm nút Đóng.
   * opts.issues: { [chỉ số bước]: [dòng ngắn] }. Bước có dòng: ✕ đỏ, chữ đỏ, dòng đỏ ngay dưới bước.
   * opts.failed: { index, line } khi một bước không chạy xong vì lỗi mạng hoặc máy chủ: bước đó đỏ,
   * các bước sau vẫn chờ. Nhiều dòng dưới một bước thì có bullet, đúng một dòng thì không bullet.
   * (Chỉnh bởi Grok Bot (Coder) — 16/12/2026, kết quả Bảo trì ngay trong busy)
   */
  function showBusyStepsResult(title, opts) {
    const modal = document.querySelector("[data-admin-busy]");
    if (!modal) return;
    const o = opts || {};
    stopBusyDots();
    stopBusyDoneCount();
    if (!busy) setBusy(true);
    removeBusySummary();
    removeBusyPrompt();
    const titleEl = document.querySelector("[data-admin-busy-title]");
    if (titleEl) {
      titleEl.textContent = title || "Bảo trì xong";
      titleEl.classList.remove("is-error", "is-attention");
    }
    const steps = document.querySelector("[data-admin-busy-steps]");
    if (steps) {
      steps.hidden = false;
      const issues = o.issues || {};
      const failed = o.failed && Number.isInteger(o.failed.index) ? o.failed : null;
      [...steps.children].forEach((li, i) => {
        const lines = failed && failed.index === i ? [failed.line] : Array.isArray(issues[i]) ? issues[i] : [];
        const red = lines.length > 0 || Boolean(failed && failed.index === i);
        li.querySelectorAll("[data-admin-busy-step-notes]").forEach((el) => el.remove());
        if (red) {
          li.className = "is-error";
          let mark = li.querySelector(".admin-busy__mark");
          if (!mark && !li.classList.contains("is-single")) {
            mark = document.createElement("span");
            li.prepend(mark);
          }
          if (mark) {
            mark.className = "admin-busy__mark admin-busy__error";
            mark.textContent = "✕";
          }
        } else if (!(failed && i > failed.index)) {
          li.className = "is-done" + (li.classList.contains("is-single") ? " is-single" : "");
          const mark = li.querySelector(".admin-busy__mark");
          if (mark) {
            mark.className = "admin-busy__mark admin-busy__tick";
            mark.textContent = "✓";
          }
        }
        li.querySelectorAll(".admin-busy__run-dots").forEach((el) => el.remove());
        if (!lines.length) return;
        let box;
        if (lines.length === 1) {
          box = document.createElement("p");
          box.className = "admin-busy__step-notes admin-busy__step-notes--single";
          box.textContent = String(lines[0]);
        } else {
          box = document.createElement("ul");
          box.className = "admin-busy__step-notes";
          for (const line of lines) {
            const note = document.createElement("li");
            note.textContent = String(line);
            box.append(note);
          }
        }
        box.setAttribute("data-admin-busy-step-notes", "1");
        li.append(box);
      });
    }
    const card = modal.querySelector(".admin-busy__card");
    const foot = document.createElement("div");
    foot.className = "admin-busy__summary-foot";
    foot.setAttribute("data-admin-busy-summary", "1");
    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "admin__btn admin__btn--cancel admin-busy__close";
    closeBtn.setAttribute("data-admin-busy-summary-close", "1");
    closeBtn.textContent = "Đóng";
    foot.append(closeBtn);
    if (card) card.append(foot);
    modal.hidden = false;
    placeAdminShell();
    bindActivate(
      closeBtn,
      () => {
        removeBusySummary();
        setBusy(false);
        if (typeof o.onClose === "function") o.onClose();
      },
      { suppressClickThrough: true }
    );
    closeBtn.focus({ preventScroll: true });
  }

  function removeBusySummary() {
    document.querySelectorAll("[data-admin-busy-summary]").forEach((el) => el.remove());
  }

  async function initBar() {
    maybeScrollAfterReload();
    ensureShell();

    const mount = document.querySelector("#photo-admin");
    if (mount) {
      mount.innerHTML = `
      <div class="admin-bar photo-admin" data-admin-bar data-state="guest">
        <div class="admin__actions">
          <button type="button" class="admin__btn admin__btn--manage" data-admin-manage hidden aria-label="Admin — ảnh hoạt động">Admin</button>
        </div>
      </div>
    `;
      bindActivate(mount.querySelector("[data-admin-manage]"), openManage);
    }

    const newsMount = document.querySelector("#notices-admin");
    if (newsMount) {
      newsMount.innerHTML = `
      <div class="admin-bar notices-admin" data-notices-admin-bar data-state="guest">
        <div class="admin__actions">
          <button type="button" class="admin__btn admin__btn--manage" data-notices-admin-manage hidden aria-label="Admin — thông báo">Admin</button>
        </div>
      </div>
    `;
      bindActivate(newsMount.querySelector("[data-notices-admin-manage]"), openNewsManage);
    }

    const scheduleMount = document.querySelector("#schedule-admin");
    if (scheduleMount) {
      scheduleMount.innerHTML = `
      <div class="admin-bar schedule-admin" data-schedule-admin-bar data-state="guest">
        <div class="admin__actions">
          <button type="button" class="admin__btn admin__btn--manage" data-schedule-admin-manage hidden aria-label="Admin — lịch học">Admin</button>
        </div>
      </div>
    `;
      bindActivate(
        scheduleMount.querySelector("[data-schedule-admin-manage]"),
        openScheduleManage
      );
    }

    const letterMount = document.querySelector("#intro-admin");
    if (letterMount) {
      letterMount.innerHTML = `
      <div class="admin-bar intro-admin" data-intro-admin-bar data-state="guest">
        <div class="admin__actions">
          <button type="button" class="admin__btn admin__btn--manage" data-intro-admin-manage hidden aria-label="Admin — giới thiệu">Admin</button>
        </div>
      </div>
    `;
      bindActivate(
        letterMount.querySelector("[data-intro-admin-manage]"),
        openLetterManage
      );
    }

    document.querySelectorAll("[data-admin-auth]").forEach((el) => {
      bindActivate(
        el,
        () => {
          if (busy) return;
          if (typeof window.closeSiteNav === "function") window.closeSiteNav();
          const session = readSession();
          if (session && session.accessToken) {
            logout();
            const base = `${window.location.pathname}${window.location.search}`;
            if (history.replaceState) history.replaceState(null, "", `${base}#home`);
            else window.location.hash = "#home";
            window.location.reload();
          } else beginLogin();
        },
        { preventDefault: true }
      );
    });
    bindOverlay();
    bindNewsOverlay();
    bindScheduleOverlay();
    bindLetterOverlay();
    bindHomeOverlay();
    bindBotPromptOverlay();

    const homeMount = document.querySelector("#home-admin");
    if (homeMount) {
      homeMount.innerHTML = `
      <div class="admin-bar hero-admin" data-hero-admin-bar data-state="guest">
        <div class="admin__actions">
          <button type="button" class="admin__btn admin__btn--manage" data-hero-admin-manage hidden aria-label="Admin — ảnh nền">Admin</button>
        </div>
      </div>
    `;
      bindActivate(homeMount.querySelector("[data-hero-admin-manage]"), openHomeManage);
    }

    const essayMount = document.querySelector("#articles-admin");
    if (essayMount) {
      essayMount.innerHTML = `
      <div class="admin-bar articles-admin" data-articles-admin-bar data-state="guest">
        <div class="admin__actions">
          <button type="button" class="admin__btn admin__btn--manage" data-articles-admin-manage hidden aria-label="Admin — bài viết">Admin</button>
        </div>
      </div>
    `;
      bindActivate(essayMount.querySelector("[data-articles-admin-manage]"), openEssayManage);
    }

    const botMount = document.querySelector("#contact-admin");
    if (botMount) {
      botMount.innerHTML = `
      <div class="admin-bar bot-admin" data-bot-admin-bar data-state="guest">
        <div class="admin__actions">
          <button type="button" class="admin__btn admin__btn--manage" data-bot-admin-manage hidden aria-label="Admin — bot">Admin</button>
        </div>
      </div>
    `;
      bindActivate(botMount.querySelector("[data-bot-admin-manage]"), openBotPromptManage);
    }

    let session = readSession();
    /* Bảo trì không còn tự chạy sau login (menu Bảo trì). Phiên cũ có cờ thì bỏ. */
    if (session && session.needsMaintenance) {
      delete session.needsMaintenance;
      writeSession(session);
    }
    if (session) {
      try {
        session = await refreshPermissions(session);
        setStatus("");
      } catch (error) {
        clearSession();
        session = null;
        setStatus("Phiên hết hạn — đăng nhập lại.", true);
        setBusy(false);
      }
    }
    updateChrome(session);
    window.dispatchEvent(new CustomEvent("mint-admin-change", { detail: session }));
  }

  window.MintAdmin = {
    getSession: readSession,
    clearSession,
    refreshPermissions,
    beginLogin,
    logout,
    commitFiles,
    finishBusyAndReload,
    persistEssayFiles,
    canManageBot,
    reserveCounter,
    showCounterProblem,
    essayHiddenInfo,
    toggleEssayHidden,
    beginBusyCheck,
    busyCommitSteps: BUSY_STEPS_COMMIT,
    failBusyCheck,
    runImageEncode,
    passBusyCheck,
    markBusySend,
    markBusyWait,
    markBusyDone,
    beginBusySteps,
    setBusyStep,
    markBusyStepError,
    showBusySummary,
    showBusyStepsResult,
    showBusyPrompt,
    closeBusy,
    isBusy: () => busy,
    refreshChrome: () => updateChrome(readSession()),
    todayDmY,
    plusDaysDmY,
    closeEssayManageToMain,
    openAdminCluster,
    closeAdminCluster,
    placeAdminShell,
    pushAdminWindow,
    setEssayManageOpen(open) {
      essayManageOpen = Boolean(open);
      updateChrome(readSession());
    },
    isEssayManageOpen: () => essayManageOpen,
  };

  window.addEventListener("viewport-refresh", placeAdminShell);

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initBar);
  } else {
    initBar();
  }
})();
