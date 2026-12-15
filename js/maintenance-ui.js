/**
 * Menu Bảo trì (sau Xuất bản). Chỉ chạy khi admin chọn — không tự chạy sau login hay sau xuất bản.
 * Bảo trì chỉ bản Khách. Còn bản nháp → hỏi: "Bỏ bản nháp và tiến hành bảo trì" (xác nhận lần 2) hoặc "Hủy, không bảo trì".
 * Kết quả tóm tắt ngay trong busy bảo trì. Xuất bản chỉ sáng khi có mục được phục hồi vào Nháp.
 * (Chỉnh bởi Grok Bot (Coder) — 14/12/2026, bảo trì chạy tay)
 */
(function () {
  const cfg = () => window.MINT_ADMIN_CONFIG || {};
  const SECTION_LABELS = {
    home: "Home",
    intro: "Lời giới thiệu",
    photos: "Ảnh hoạt động",
    news: "Thông báo",
    schedule: "Lịch học",
    essays: "Bài viết",
    bot: "Mint bot",
    other: "khác",
  };
  const RUN_STEP = "Bảo trì ảnh hoạt động và bài viết";
  const DISCARD_STEP = "Bỏ bản nháp";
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

  function menuLink() {
    return document.querySelector("[data-maint-open]");
  }

  function menuItem() {
    return document.querySelector("[data-maint-item]");
  }

  function applyMenu() {
    const item = menuItem();
    if (!item) return;
    const s = session();
    item.hidden = !(s && s.canWrite && s.accessToken);
  }

  async function api(path, method) {
    const s = session();
    if (!s) return { ok: false, status: 401, data: {} };
    const res = await fetch(apiBase() + path + (method === "GET" ? "?t=" + Date.now() : ""), {
      method,
      headers: {
        Authorization: "Bearer " + s.accessToken,
        "Content-Type": "application/json",
      },
      body: method === "GET" ? undefined : "{}",
      cache: "no-store",
    });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
  }

  function ensureOverlay() {
    let overlay = document.querySelector("[data-maint-overlay]");
    if (overlay) return overlay;
    overlay = document.createElement("div");
    overlay.className = "admin-overlay maint-overlay";
    overlay.hidden = true;
    overlay.setAttribute("data-maint-overlay", "1");
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-label", "Bảo trì");
    overlay.innerHTML =
      '<div class="admin-overlay__chrome"><div class="admin-overlay__titles">' +
      '<h2 class="admin-overlay__title" data-maint-title>Bảo trì</h2></div></div>' +
      '<div class="admin-overlay__body"><p class="maint-overlay__text" data-maint-text></p>' +
      '<p class="maint-overlay__note" data-maint-note></p></div>' +
      '<div class="admin-overlay__foot maint-overlay__foot" data-maint-actions></div>';
    document.documentElement.append(overlay);
    if (window.MintPageScrollLock && window.MintPageScrollLock.bindTouchShield) {
      window.MintPageScrollLock.bindTouchShield(overlay);
    }
    return overlay;
  }

  function showDialog(opts) {
    const overlay = ensureOverlay();
    overlay.querySelector("[data-maint-title]").textContent = opts.title || "Bảo trì";
    overlay.querySelector("[data-maint-text]").textContent = opts.text || "";
    overlay.querySelector("[data-maint-note]").textContent = opts.note || "";
    const actions = overlay.querySelector("[data-maint-actions]");
    actions.replaceChildren();
    for (const btn of opts.buttons || []) {
      const el = document.createElement("button");
      el.type = "button";
      el.className = "admin__btn " + (btn.primary ? "admin__btn--primary" : "admin__btn--cancel");
      if (btn.danger) el.classList.add("maint-overlay__danger");
      if (btn.data) el.setAttribute(btn.data, "1");
      el.textContent = btn.label;
      if (typeof bindActivate === "function") bindActivate(el, btn.onClick);
      else el.addEventListener("click", btn.onClick);
      actions.append(el);
    }
    actions.hidden = !(opts.buttons && opts.buttons.length);
    if (overlay.hidden) {
      overlay.hidden = false;
      if (window.MintPageScrollLock) window.MintPageScrollLock.lock();
    }
    const a = admin();
    if (a && a.placeAdminShell) a.placeAdminShell();
  }

  function closeDialog() {
    const overlay = document.querySelector("[data-maint-overlay]");
    if (overlay && !overlay.hidden) {
      overlay.hidden = true;
      if (window.MintPageScrollLock) window.MintPageScrollLock.unlock();
    }
  }

  function cancel() {
    closeDialog();
    running = false;
  }

  function workerMissing() {
    showDialog({
      title: "Bảo trì",
      text: "Worker chưa có chức năng Bảo trì mới. Cần cập nhật Worker (merge vào main) rồi thử lại.",
      buttons: [{ label: "Đóng", primary: true, onClick: cancel }],
    });
  }

  async function open() {
    const a = admin();
    if (running || (a && a.isBusy && a.isBusy())) return;
    const s = session();
    if (!s || !s.canWrite) return;
    if (typeof window.closeSiteNav === "function") window.closeSiteNav();
    running = true;
    showDialog({ title: "Bảo trì", text: "Đang kiểm tra bản nháp…", buttons: [] });
    let status;
    try {
      status = await api("/maintenance", "GET");
    } catch (error) {
      status = { ok: false, status: 0, data: {} };
    }
    if (status.status === 404 || status.status === 405) return workerMissing();
    if (!status.ok) {
      showDialog({
        title: "Bảo trì",
        text: "Không kiểm tra được bản nháp (lỗi " + (status.status || "mạng") + "). Thử lại sau.",
        buttons: [{ label: "Đóng", primary: true, onClick: cancel }],
      });
      return;
    }
    const drafts = Number(status.data.drafts) || 0;
    if (drafts > 0) {
      const names = (status.data.sections || []).map((id) => SECTION_LABELS[id] || id).join(", ");
      showDialog({
        title: "Đang có bản nháp",
        text:
          "Đang có thay đổi chưa xuất bản" + (names ? " (" + names + ")" : "") +
          ". Bảo trì chỉ chạy trên bản Khách, nên phải bỏ hết bản nháp trước.",
        note: "Muốn giữ thay đổi thì chọn Hủy, Xuất bản trước rồi chạy Bảo trì sau.",
        buttons: [
          { label: "Hủy, không bảo trì", onClick: cancel, data: "data-maint-cancel" },
          { label: "Bỏ bản nháp và tiến hành bảo trì", primary: true, danger: true, onClick: confirmDiscard, data: "data-maint-discard" },
        ],
      });
      return;
    }
    closeDialog();
    await runMaintenance(false);
  }

  function confirmDiscard() {
    showDialog({
      title: "Xác nhận bỏ bản nháp",
      text: "Mọi thay đổi chưa xuất bản, kể cả ảnh và bài mới up, sẽ bị xoá và không lấy lại được.",
      note: "Chắc chắn bỏ bản nháp và tiến hành bảo trì?",
      buttons: [
        { label: "Hủy, không bảo trì", onClick: cancel, data: "data-maint-cancel" },
        {
          label: "Bỏ bản nháp và tiến hành bảo trì",
          primary: true,
          danger: true,
          data: "data-maint-discard-confirm",
          onClick: () => {
            closeDialog();
            runMaintenance(true);
          },
        },
      ],
    });
  }

  async function runMaintenance(discard) {
    const a = admin();
    const pure = window.MintAdminPure;
    const steps = discard ? [DISCARD_STEP, RUN_STEP] : [RUN_STEP];
    if (a && a.beginBusySteps) await a.beginBusySteps(steps, "Đang bảo trì");
    let discarded = false;
    try {
      if (discard) {
        let done = false;
        for (let guard = 0; !done && guard < 100; guard += 1) {
          const res = await api("/maintenance/discard-drafts", "POST");
          if (res.status === 404 || res.status === 405) throw new Error("worker_missing");
          if (!res.ok) throw new Error(res.data.error || "discard_failed");
          discarded = true;
          done = Boolean(res.data.done);
        }
        if (!done) throw new Error("discard_incomplete");
        if (a && a.setBusyStep) a.setBusyStep(1);
      }
      const res = await api("/maintenance/run", "POST");
      if (res.status === 404 || res.status === 405) throw new Error("worker_missing");
      if (res.status === 409) throw new Error("draft_exists");
      if (!res.ok) throw new Error(res.data.error || "maintenance_failed");
      const lines =
        pure && pure.maintenanceSummaryLines
          ? pure.maintenanceSummaryLines(res.data, { discarded })
          : [{ text: "Bảo trì xong.", tone: "ok" }];
      const reload = discarded || Boolean(res.data.restored);
      finish("Bảo trì xong", lines, reload);
    } catch (error) {
      const code = String((error && error.message) || "");
      const lines = [];
      if (code === "worker_missing") lines.push({ text: "Worker chưa có chức năng Bảo trì mới (cần merge vào main).", tone: "warn" });
      else if (code === "draft_exists") lines.push({ text: "Vẫn còn bản nháp nên chưa bảo trì. Thử lại.", tone: "warn" });
      else lines.push({ text: "Bảo trì lỗi (" + (code || "mạng") + "). Thử lại sau.", tone: "warn" });
      if (discarded) lines.push({ text: "Bản nháp đã bị bỏ (một phần hoặc toàn bộ).", tone: "info" });
      finish("Bảo trì chưa xong", lines, discarded);
    }
  }

  function finish(title, lines, reload) {
    const a = admin();
    const done = () => {
      running = false;
      if (reload) window.location.reload();
      else if (window.MintPublish && window.MintPublish.refresh) window.MintPublish.refresh().catch(() => {});
    };
    if (a && a.showBusySummary) /* Danh sách đánh số như tóm tắt sau Xuất bản. (Chỉnh bởi Grok Bot (Coder) — 15/12/2026) */
    a.showBusySummary(title, lines, { onClose: done, ordered: true });
    else done();
  }

  const link = menuLink();
  if (link) {
    const handler = (event) => {
      if (event && event.preventDefault) event.preventDefault();
      open();
    };
    if (typeof bindActivate === "function") bindActivate(link, handler);
    else link.addEventListener("click", handler);
  }
  window.addEventListener("mint-admin-change", applyMenu);
  window.MintMaintenance = { open };
  applyMenu();
})();
