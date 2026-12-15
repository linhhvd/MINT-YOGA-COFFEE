/**
 * Menu Reset (sau Bảo trì). Chỉ admin full quyền thấy và dùng được; Worker cũng chặn 403.
 * Khung busy cảnh báo đỏ + checkbox từng mục, mặc định không chọn. Nút Reset, Sao lưu rồi Reset, Hủy.
 * Xác nhận lần 2 trước khi chạy. Worker làm theo từng phần, client gọi tiếp tới khi xong.
 * (Chỉnh bởi Grok Bot (Coder) — 16/12/2026, Reset)
 */
(function () {
  const cfg = () => window.MINT_ADMIN_CONFIG || {};
  const SECTIONS = [
    { id: "home", label: "Home" },
    { id: "intro", label: "Lời giới thiệu" },
    { id: "photos", label: "Ảnh hoạt động" },
    { id: "news", label: "Thông báo" },
    { id: "schedule", label: "Lịch học" },
    { id: "essays", label: "Bài viết" },
    { id: "bot", label: "Mint bot" },
  ];
  const BACKUP_STEP = "Sao lưu dữ liệu mục đã chọn";
  const DELETE_STEP = "Xóa sạch Nháp và Khách, đặt lại bộ đếm";
  let running = false;

  function storageKey() {
    return cfg().storageKey || "mint.admin.github";
  }

  function session() {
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

  function apiBase() {
    return String(cfg().dataApiBase || "https://mint-yoga-coffee.linh-hvd.workers.dev/api").replace(/\/$/, "");
  }

  function admin() {
    return window.MintAdmin || null;
  }

  /** Admin full quyền: như canManageBot trong admin.js. */
  function fullAdmin(s) {
    const a = admin();
    if (a && typeof a.canManageBot === "function") return Boolean(a.canManageBot(s));
    const raw = cfg().adminBotLogin || "linhhvd";
    const list = (Array.isArray(raw) ? raw : String(raw).split(/[\s,]+/)).map((v) => String(v).trim().toLowerCase()).filter(Boolean);
    return Boolean(s && s.canWrite && list.includes(String(s.login || "").toLowerCase()));
  }

  function sectionLabel(id) {
    const row = SECTIONS.find((s) => s.id === id);
    return row ? row.label : id;
  }

  function applyMenu() {
    const item = document.querySelector("[data-reset-item]");
    if (!item) return;
    item.hidden = !fullAdmin(session());
  }

  async function api(path, method, body) {
    const s = session();
    if (!s) return { ok: false, status: 401, data: {} };
    const res = await fetch(apiBase() + path + (method === "GET" ? "?t=" + Date.now() : ""), {
      method,
      headers: { Authorization: "Bearer " + s.accessToken, "Content-Type": "application/json" },
      body: method === "GET" ? undefined : JSON.stringify(body || {}),
      cache: "no-store",
    });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
  }

  function cancel() {
    const a = admin();
    if (a && a.closeBusy) a.closeBusy();
    running = false;
  }

  function promptBusy(opts) {
    const a = admin();
    if (a && a.showBusyPrompt) a.showBusyPrompt(opts);
    else cancel();
  }

  function fail(text) {
    promptBusy({ title: "Reset chưa chạy", danger: true, text, buttons: [{ label: "Đóng", primary: true, onClick: cancel }] });
  }

  async function open() {
    const a = admin();
    if (running || (a && a.isBusy && a.isBusy())) return;
    const s = session();
    if (!fullAdmin(s)) return;
    if (typeof window.closeSiteNav === "function") window.closeSiteNav();
    running = true;
    if (a && a.beginBusySteps) await a.beginBusySteps(["Kiểm tra trạng thái Reset"], "Reset dữ liệu", { bullets: true });
    let status;
    try {
      status = await api("/admin/reset", "GET");
    } catch (error) {
      status = { ok: false, status: 0, data: {} };
    }
    if (status.status === 404 || status.status === 405) return fail("Worker chưa có chức năng Reset, cần merge vào main rồi thử lại.");
    if (status.status === 403) return fail("Chỉ admin full quyền được Reset.");
    if (!status.ok) return fail("Không kiểm tra được trạng thái Reset, lỗi " + (status.status || "mạng") + ". Thử lại sau.");
    if (status.data.running) {
      promptBusy({
        title: "Reset chưa xong",
        danger: true,
        lines: ["Lần Reset trước dừng giữa chừng.", "Trong lúc này trang không nhận lệnh ghi khác.", "Chạy tiếp để hoàn tất?"],
        bullets: (status.data.sections || []).map(sectionLabel),
        buttons: [
          { label: "Chạy tiếp", primary: true, danger: true, data: "data-reset-resume", onClick: () => run(status.data.sections || [], Boolean(status.data.backup), true) },
          { label: "Hủy", onClick: cancel, data: "data-reset-cancel" },
        ],
      });
      return;
    }
    choose([]);
  }

  /** Bước 1: chọn mục. */
  function choose(preset) {
    const box = document.createElement("div");
    box.className = "reset-pick";
    box.setAttribute("data-reset-pick", "1");
    for (const sec of SECTIONS) {
      const label = document.createElement("label");
      label.className = "reset-pick__row";
      const input = document.createElement("input");
      input.type = "checkbox";
      input.value = sec.id;
      input.checked = preset.includes(sec.id);
      input.setAttribute("data-reset-section", sec.id);
      const span = document.createElement("span");
      span.textContent = sec.label;
      label.append(input, span);
      box.append(label);
    }
    const err = document.createElement("p");
    err.className = "reset-pick__error";
    err.hidden = true;
    err.textContent = "Chọn ít nhất một mục.";
    box.append(err);
    const picked = () => [...box.querySelectorAll("input[data-reset-section]")].filter((el) => el.checked).map((el) => el.value);
    const go = (backup) => {
      const ids = picked();
      if (!ids.length) {
        err.hidden = false;
        return;
      }
      confirmRun(ids, backup);
    };
    promptBusy({
      title: "Reset dữ liệu",
      danger: true,
      lines: [
        "Reset xóa sạch mục được chọn, cả bản Nháp lẫn bản Khách, trong kho R2 và KV.",
        "Bộ đếm tên file và danh sách bài về số đầu. Không hoàn tác.",
      ],
      content: box,
      note: "Sao lưu rồi Reset: chép toàn bộ dữ liệu mục được chọn vào thư mục backup trong R2 trước khi xóa.",
      buttons: [
        { label: "Reset", primary: true, danger: true, data: "data-reset-go", onClick: () => go(false) },
        { label: "Sao lưu rồi Reset", primary: true, data: "data-reset-backup", onClick: () => go(true) },
        { label: "Hủy", onClick: cancel, data: "data-reset-cancel" },
      ],
    });
  }

  /** Bước 2: xác nhận lần 2. */
  function confirmRun(ids, backup) {
    promptBusy({
      title: "Xác nhận Reset",
      danger: true,
      lines: ["Xóa sạch " + ids.length + " mục? Không hoàn tác."],
      bullets: ids.map(sectionLabel),
      note: backup ? "Sẽ sao lưu trước, sao lưu lỗi thì không xóa gì." : "Không sao lưu.",
      buttons: [
        { label: "Xóa sạch", primary: true, danger: true, data: "data-reset-confirm", onClick: () => run(ids, backup, false) },
        { label: "Quay lại", onClick: () => choose(ids), data: "data-reset-back" },
        { label: "Hủy", onClick: cancel, data: "data-reset-cancel" },
      ],
    });
  }

  async function run(ids, backup, resume) {
    const a = admin();
    const steps = backup ? [BACKUP_STEP, DELETE_STEP] : [DELETE_STEP];
    if (a && a.beginBusySteps) await a.beginBusySteps(steps, "Đang Reset", { bullets: true });
    let res;
    try {
      res = resume ? await api("/admin/reset/step", "POST", {}) : await api("/admin/reset", "POST", { sections: ids, backup, confirm: "RESET" });
      for (let guard = 0; res.ok && !res.data.done && guard < 5000; guard += 1) {
        if (backup && res.data.phase === "delete" && a && a.setBusyStep) a.setBusyStep(1);
        res = await api("/admin/reset/step", "POST", {});
      }
    } catch (error) {
      res = { ok: false, status: 0, data: { error: "network" } };
    }
    if (res.ok && res.data.done && a && a.setBusyStep) a.setBusyStep(steps.length);
    const pure = window.MintAdminPure;
    const lines = pure && pure.resetSummaryLines ? pure.resetSummaryLines(res.data, { status: res.status, sections: ids }) : [{ text: res.ok ? "Reset xong." : "Reset lỗi.", tone: res.ok ? "ok" : "warn" }];
    const title = res.ok && res.data.done ? "Reset xong" : "Reset chưa xong";
    const reload = Boolean(res.ok && res.data.done);
    const done = () => {
      running = false;
      if (reload) {
        try {
          history.replaceState(null, "", location.pathname + location.search);
        } catch (error) {
          /* ignore */
        }
        window.location.reload();
      }
    };
    if (a && a.showBusySummary) a.showBusySummary(title, lines, { onClose: done, ordered: false });
    else done();
  }

  const link = document.querySelector("[data-reset-open]");
  if (link) {
    const handler = (event) => {
      if (event && event.preventDefault) event.preventDefault();
      open();
    };
    if (typeof bindActivate === "function") bindActivate(link, handler);
    else link.addEventListener("click", handler);
  }
  window.addEventListener("mint-admin-change", applyMenu);
  window.MintReset = { open, applyMenu };
  applyMenu();
})();
