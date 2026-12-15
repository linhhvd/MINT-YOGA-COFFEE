/**
 * Menu Xuất bản: admin luôn xem nháp. Nút bật khi nháp khác bản khách.
 */
(function () {
  const cfg = () => window.MINT_ADMIN_CONFIG || {};
  const PUBLISH_TIMEOUT_TEXT =
    "Timeout 180s. Trang xuất bản chưa thấy cập nhật. Logout và kiểm tra lại nội dung.";
  const PUBLISH_POLL_MS = 5 * 1000;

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

  function canPublishBot(login) {
    const raw = cfg().adminBotLogin || "linhhvd";
    return String(raw)
      .split(/[\s,]+/)
      .map((name) => name.trim().toLowerCase())
      .filter(Boolean)
      .includes(String(login || "").toLowerCase());
  }

  let status = null;
  let overlayOpen = false;
  /** Sau khi chờ bản khách xong hoặc hết giờ: chữ Xuất bản tắt đến lần Lưu sau. */
  let menuHeldOff = false;

  function menuLink() {
    return document.querySelector("[data-publish-open]");
  }

  function menuItem() {
    return document.querySelector("[data-publish-item]");
  }

  function applyMenu() {
    const link = menuLink();
    const item = menuItem();
    const s = session();
    if (!link || !item) return;
    const show = Boolean(s && s.canWrite && s.accessToken);
    item.hidden = !show;
    const dirty = Boolean(status && status.dirty) && !menuHeldOff;
    if (dirty && show) link.removeAttribute("aria-disabled");
    else link.setAttribute("aria-disabled", "true");
    repaintBars();
  }

  /**
   * Mục còn thay đổi chưa xuất bản (id), cho nhãn trên admin bar. Rỗng khi menu đang tạm tắt sau xuất bản.
   * (Chỉnh bởi Grok Bot (Coder) — 14/12/2026, bảo trì chạy tay)
   */
  function changedSections() {
    if (!status || menuHeldOff || !Array.isArray(status.sections)) return [];
    return status.sections.filter((section) => section.changed).map((section) => section.id);
  }

  function repaintBars() {
    if (window.MintAdmin && typeof window.MintAdmin.refreshChrome === "function") window.MintAdmin.refreshChrome();
  }

  function holdPublishMenuOff() {
    menuHeldOff = true;
    applyMenu();
  }

  /** Timeout: chỉ còn X. Hủy và Đồng ý ẩn để khỏi hiểu nhầm là chép tiếp. */
  function setPublishActionsVisible(visible) {
    const overlay = document.querySelector("[data-publish-overlay]");
    if (!overlay) return;
    const foot = overlay.querySelector(".admin-overlay__foot");
    const cancel = overlay.querySelector("[data-publish-cancel]");
    const confirmBtn = overlay.querySelector("[data-publish-confirm]");
    if (cancel) cancel.hidden = !visible;
    if (confirmBtn) confirmBtn.hidden = !visible;
    if (foot) foot.hidden = !visible;
  }

  async function refresh(opts) {
    const s = session();
    if (!s || !s.accessToken || !s.canWrite) {
      status = null;
      menuHeldOff = false;
      applyMenu();
      return null;
    }
    if (!(opts && opts.keepHold)) menuHeldOff = false;
    if (window.MintDataApi && window.MintDataApi.ensureDraftTicket) {
      await window.MintDataApi.ensureDraftTicket().catch(() => {});
    }
    const res = await fetch(`${apiBase()}/publish?t=${Date.now()}`, {
      headers: { Authorization: `Bearer ${s.accessToken}` },
      cache: "no-store",
    });
    if (!res.ok) {
      status = null;
      applyMenu();
      return null;
    }
    status = await res.json();
    applyMenu();
    if (overlayOpen) renderList();
    return status;
  }

  function ensureOverlay() {
    let overlay = document.querySelector("[data-publish-overlay]");
    if (overlay) return overlay;
    overlay = document.createElement("div");
    overlay.className = "admin-overlay publish-overlay";
    overlay.hidden = true;
    overlay.setAttribute("data-publish-overlay", "1");
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-label", "Xác nhận xuất bản");
    overlay.innerHTML = `
      <button type="button" class="photo-overlay__close" aria-label="Đóng" data-publish-close></button>
      <div class="admin-overlay__chrome">
        <div class="admin-overlay__titles">
          <h2 class="admin-overlay__title">Xác nhận xuất bản</h2>
        </div>
      </div>
      <div class="admin-overlay__body">
        <ul class="publish-overlay__list" data-publish-list></ul>
        <p class="publish-overlay__note" data-publish-note></p>
      </div>
      <div class="admin-overlay__foot">
        <button type="button" class="admin__btn admin__btn--cancel" data-publish-cancel>Hủy</button>
        <button type="button" class="admin__btn admin__btn--primary" data-publish-confirm>Đồng ý</button>
      </div>
    `;
    document.documentElement.append(overlay);
    bindActivate(overlay.querySelector("[data-publish-close]"), close);
    bindActivate(overlay.querySelector("[data-publish-cancel]"), close);
    bindActivate(overlay.querySelector("[data-publish-confirm]"), confirm);
    return overlay;
  }

  function renderList() {
    const list = document.querySelector("[data-publish-list]");
    const note = document.querySelector("[data-publish-note]");
    const confirmBtn = document.querySelector("[data-publish-confirm]");
    if (!list) return;
    const s = session();
    const botOk = canPublishBot(s && s.login);
    list.replaceChildren();
    const sections = (status && status.sections) || [];
    for (const section of sections) {
      const li = document.createElement("li");
      li.append(document.createTextNode(`${section.label}: `));
      const state = document.createElement("span");
      state.textContent = section.changed ? "có thay đổi" : "không thay đổi";
      if (section.changed) state.className = "publish-overlay__changed";
      li.append(state);
      list.append(li);
    }
    const copyable = sections.filter((section) => section.changed && (section.id !== "bot" || botOk));
    const botChanged = sections.some((section) => section.id === "bot" && section.changed);
    if (note) {
      note.textContent =
        botChanged && !botOk ? "Mint bot chỉ linhhvd xuất bản được. Đồng ý không chép mục đó." : "";
    }
    if (confirmBtn) confirmBtn.disabled = copyable.length === 0;
  }

  function open() {
    const link = menuLink();
    if (!link || link.getAttribute("aria-disabled") === "true") return;
    if (window.MintAdmin && window.MintAdmin.isBusy && window.MintAdmin.isBusy()) return;
    if (typeof window.closeSiteNav === "function") window.closeSiteNav();
    const overlay = ensureOverlay();
    overlay.hidden = false;
    overlayOpen = true;
    setPublishActionsVisible(true);
    if (window.MintAdmin && window.MintAdmin.placeAdminShell) window.MintAdmin.placeAdminShell();
    if (window.MintPageScrollLock) window.MintPageScrollLock.lock();
    renderList();
    refresh();
  }

  function close() {
    const overlay = document.querySelector("[data-publish-overlay]");
    if (window.MintPageScrollLock) window.MintPageScrollLock.unlock();
    overlayOpen = false;
    if (overlay) overlay.hidden = true;
  }

  async function confirm() {
    const s = session();
    const confirmBtn = document.querySelector("[data-publish-confirm]");
    if (!s || !status || !confirmBtn || confirmBtn.disabled) return;
    confirmBtn.disabled = true;
    const admin = window.MintAdmin;
    const botOk = canPublishBot(s.login);
    const todo = status.sections.filter((section) => section.changed && (section.id !== "bot" || botOk));
    const steps = todo.map((section) => `Chép ${section.label}`);
    steps.push("Chờ cập nhật");
    if (admin && admin.beginBusySteps) await admin.beginBusySteps(steps, "Cập nhật trang xuất bản");
    const expects = [];
    /* Kết quả từng mục để hiện tóm tắt sau Xuất bản. (Chỉnh bởi Grok Bot (Coder) — 15/12/2026) */
    const results = todo.map((section) => ({ id: section.id, label: section.label || section.id, state: "pending" }));
    let current = -1;
    try {
      for (let i = 0; i < todo.length; i += 1) {
        const section = todo[i];
        current = i;
        if (admin && admin.setBusyStep) admin.setBusyStep(i);
        let done = false;
        let guard = 0;
        let fingerprint = "";
        while (!done && guard < 40) {
          const res = await fetch(`${apiBase()}/publish`, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${s.accessToken}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ section: section.id }),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(data.error || "publish_failed");
          done = Boolean(data.done);
          if (data.fingerprint) fingerprint = data.fingerprint;
          guard += 1;
        }
        if (!done) throw new Error("publish_incomplete");
        results[i].state = "ok";
        if (fingerprint) expects.push({ id: section.id, fingerprint });
      }
    } catch (error) {
      if (confirmBtn) confirmBtn.disabled = false;
      const note = document.querySelector("[data-publish-note]");
      if (note) note.textContent = "Xuất bản chưa xong. Bấm Đồng ý để chép tiếp.";
      /* Lỗi giữa chừng: hiện tóm tắt trong khung busy, mục lỗi ghi rõ là lỗi. (Chỉnh bởi Grok Bot (Coder) — 15/12/2026) */
      if (current >= 0 && results[current]) results[current].state = "failed";
      if (admin && admin.showBusySummary) admin.showBusySummary("Xuất bản chưa xong", publishDoneLines(results), { ordered: true });
      else if (admin && admin.failBusyCheck) admin.failBusyCheck();
      return;
    }
    if (admin && admin.setBusyStep) admin.setBusyStep(todo.length);
    const ready = await waitPublishedVisible(s, expects);
    if (!ready) {
      if (confirmBtn) confirmBtn.disabled = false;
      if (admin && admin.failBusyCheck) admin.failBusyCheck();
      holdPublishMenuOff();
      await refresh({ keepHold: true });
      const note = document.querySelector("[data-publish-note]");
      if (note) note.textContent = PUBLISH_TIMEOUT_TEXT;
      setPublishActionsVisible(false);
      return;
    }
    holdPublishMenuOff();
    await refresh({ keepHold: true });
    close();
    /* Tóm tắt các mục đã xuất bản trong khung busy. (Chỉnh bởi Grok Bot (Coder) — 15/12/2026) */
    if (admin && admin.showBusySummary) admin.showBusySummary("Xuất bản xong", publishDoneLines(results), { ordered: true });
    else if (admin && admin.failBusyCheck) admin.failBusyCheck();
  }

  /** Tóm tắt sau Xuất bản. Chỉ liệt kê các mục đã xuất bản hoặc lỗi. (Chỉnh bởi Grok Bot (Coder) — 15/12/2026) */
  function publishDoneLines(results) {
    const pure = window.MintAdminPure;
    if (pure && typeof pure.publishSummaryLines === "function") return pure.publishSummaryLines(results);
    return (Array.isArray(results) ? results : []).map((row) => ({
      text:
        row.state === "failed"
          ? `Thay đổi ở ${row.label} chưa xuất bản được (lỗi).`
          : row.state === "pending"
            ? `Thay đổi ở ${row.label} chưa được xuất bản.`
            : `Thay đổi ở ${row.label} đã được xuất bản`,
      tone: row.state === "failed" ? "warn" : row.state === "pending" ? "info" : "ok",
    }));
  }

  function sleep(ms) {
    return new Promise((resolve) => {
      window.setTimeout(resolve, ms);
    });
  }

  /** Chờ bản khách đọc lại trùng dấu vừa ghi. Không tải lại trang nháp. */
  async function waitPublishedVisible(s, expects) {
    const pending = (expects || []).filter((row) => row && row.id && row.fingerprint);
    const started = Date.now();
    const limitMs = 180 * 1000;
    while (pending.length && Date.now() - started < limitMs) {
      const still = [];
      for (const row of pending) {
        const url = `${apiBase()}/publish?section=${encodeURIComponent(row.id)}&expect=${encodeURIComponent(row.fingerprint)}&t=${Date.now()}`;
        let ready = false;
        try {
          const res = await fetch(url, {
            headers: { Authorization: `Bearer ${s.accessToken}` },
            cache: "no-store",
          });
          const data = await res.json().catch(() => ({}));
          ready = Boolean(res.ok && data.ready);
        } catch (error) {
          ready = false;
        }
        if (!ready) still.push(row);
      }
      if (!still.length) return true;
      pending.splice(0, pending.length, ...still);
      await sleep(PUBLISH_POLL_MS);
    }
    return pending.length === 0;
  }

  function onSessionChange() {
    if (window.MintDataApi && window.MintDataApi.ensureDraftTicket) {
      window.MintDataApi.ensureDraftTicket().catch(() => {});
    }
    refresh().catch(() => applyMenu());
  }

  const link = menuLink();
  if (link && typeof bindActivate === "function") {
    bindActivate(link, (event) => {
      event.preventDefault();
      open();
    });
  }
  window.addEventListener("mint-admin-change", onSessionChange);
  window.MintPublish = { refresh, open, close, changedSections, status: () => status };
  onSessionChange();
})();
