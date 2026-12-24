/**
 * Menu Xuất bản: admin luôn xem nháp. Nút bật khi nháp khác bản khách.
 */
(function () {
  const cfg = () => window.MINT_ADMIN_CONFIG || {};
  const PUBLISH_TIMEOUT_TEXT =
    "Timeout 180s. Trang xuất bản chưa thấy cập nhật. Logout và kiểm tra lại nội dung.";
  const PUBLISH_STATUS_CLEAR_TIMEOUT_TEXT =
    "Nội dung Khách đã cập nhật nhưng trạng thái «có thay đổi» chưa kịp tắt — KV có thể chậm. Tải lại trang sau vài phút hoặc mở Xuất bản kiểm tra lại.";
  const PUBLISH_POLL_MS = 5 * 1000;
  const PUBLISH_STATUS_CLEAR_MS = 90 * 1000;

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
  /** Đang chạy Xuất bản trong khung busy. */
  let running = false;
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
    return status;
  }

  /*
   * Xuất bản dùng khung busy của admin, giống Bảo trì, không còn overlay riêng.
   * Kiểm tra → câu hỏi với danh sách mục có thay đổi → các bước → kết quả + Đóng.
   * (Chỉnh bởi Grok Bot (Coder) — 15/12/2026)
   */
  const CHECK_STEP = "Kiểm tra thay đổi";
  const PUBLISH_TITLE = "Xuất bản";
  const BOT_NOTE = "Mint bot chỉ linhhvd xuất bản được. Tiếp tục không chép mục đó.";

  function adminApi() {
    return window.MintAdmin || null;
  }

  function cancelPublish() {
    const a = adminApi();
    if (a && a.closeBusy) a.closeBusy();
    running = false;
  }

  function showPrompt(opts) {
    const a = adminApi();
    if (a && a.showBusyPrompt) a.showBusyPrompt(opts);
    else cancelPublish();
  }

  /** Các mục có thay đổi mà tài khoản này được chép. Mint bot chỉ linhhvd. */
  function publishableSections() {
    const s = session();
    const botOk = canPublishBot(s && s.login);
    const sections = (status && status.sections) || [];
    return sections.filter((section) => section.changed && (section.id !== "bot" || botOk));
  }

  function botBlocked() {
    const s = session();
    const sections = (status && status.sections) || [];
    return !canPublishBot(s && s.login) && sections.some((section) => section.id === "bot" && section.changed);
  }

  async function open() {
    const link = menuLink();
    if (!link || link.getAttribute("aria-disabled") === "true") return;
    const a = adminApi();
    if (running || (a && a.isBusy && a.isBusy())) return;
    if (typeof window.closeSiteNav === "function") window.closeSiteNav();
    running = true;
    if (a && a.beginBusySteps) await a.beginBusySteps([CHECK_STEP], PUBLISH_TITLE, { bullets: true });
    let fresh = null;
    try {
      fresh = await refresh();
    } catch (error) {
      fresh = null;
    }
    if (!fresh) {
      showPrompt({
        title: PUBLISH_TITLE,
        lines: ["Không kiểm tra được các mục có thay đổi. Thử lại sau."],
        buttons: [{ label: "Đóng", primary: true, onClick: cancelPublish }],
      });
      return;
    }
    const todo = publishableSections();
    const note = botBlocked() ? BOT_NOTE : "";
    if (!todo.length) {
      showPrompt({
        title: PUBLISH_TITLE,
        lines: ["Không có mục nào để xuất bản."],
        note,
        buttons: [{ label: "Đóng", primary: true, onClick: cancelPublish }],
      });
      return;
    }
    showPrompt({
      title: PUBLISH_TITLE,
      lines: ["Các mục có thay đổi sẽ được xuất bản lên trang Khách."],
      bullets: todo.map((section) => section.label || section.id),
      note,
      buttons: [
        { label: "Tiếp tục", primary: true, data: "data-publish-confirm", onClick: confirm },
        { label: "Hủy", danger: true, data: "data-publish-cancel", onClick: cancelPublish },
      ],
    });
  }

  async function confirm() {
    const s = session();
    if (!s || !status) return;
    const admin = adminApi();
    const todo = publishableSections();
    if (!todo.length) {
      cancelPublish();
      return;
    }
    const steps = todo.map((section) => "Chép " + section.label);
    steps.push("Chờ cập nhật");
    if (admin && admin.beginBusySteps) await admin.beginBusySteps(steps, "Đang xuất bản", { bullets: true });
    const expects = [];
    const results = todo.map((section) => ({ id: section.id, label: section.label || section.id, state: "pending" }));
    let current = -1;
    const finish = (title, lines, afterClose) => {
      const done = () => {
        running = false;
        if (afterClose) afterClose();
      };
      /* Kết quả dạng gạch đầu dòng, không đánh số. */
      if (admin && admin.showBusySummary) admin.showBusySummary(title, lines, { ordered: false, onClose: done });
      else {
        if (admin && admin.failBusyCheck) admin.failBusyCheck();
        done();
      }
    };
    try {
      for (let i = 0; i < todo.length; i += 1) {
        const section = todo[i];
        current = i;
        if (admin && admin.setBusyStep) admin.setBusyStep(i);
        let done = false;
        let guard = 0;
        let fingerprint = "";
        while (!done && guard < 40) {
          const res = await fetch(apiBase() + "/publish", {
            method: "POST",
            headers: {
              Authorization: "Bearer " + s.accessToken,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ section: section.id }),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(data.error || "publish_failed");
          done = Boolean(data.done);
          if (data.fingerprint) fingerprint = data.fingerprint;
          if (data.noop) results[i].state = "noop";
          guard += 1;
        }
        if (!done) throw new Error("publish_incomplete");
        if (results[i].state !== "noop") results[i].state = "ok";
        if (fingerprint) expects.push({ id: section.id, fingerprint });
      }
    } catch (error) {
      /* Lỗi giữa chừng: kết quả trong khung busy, mục lỗi ghi rõ là lỗi. */
      if (admin && admin.markBusyStepError) admin.markBusyStepError();
      if (current >= 0 && results[current]) results[current].state = "failed";
      const lines = publishDoneLines(results);
      lines.push({ text: "Bấm Xuất bản lần nữa để chép tiếp.", tone: "info" });
      finish("Xuất bản chưa xong", lines, () => {
        refresh().catch(() => {});
      });
      return;
    }
    if (admin && admin.setBusyStep) admin.setBusyStep(todo.length);
    const ready = await waitPublishedVisible(s, expects);
    const cleared = await waitSectionsCleared(s, todo.map((row) => row.id));
    holdPublishMenuOff();
    await refresh({ keepHold: true });
    const lines = publishDoneLines(results);
    if (!ready) {
      if (admin && admin.markBusyStepError) admin.markBusyStepError();
      finish("Xuất bản chưa xong", [{ text: PUBLISH_TIMEOUT_TEXT, tone: "warn" }]);
      return;
    }
    if (!cleared.ok) {
      if (admin && admin.markBusyStepError) admin.markBusyStepError();
      lines.push({ text: PUBLISH_STATUS_CLEAR_TIMEOUT_TEXT, tone: "warn" });
      finish("Xuất bản xong — trạng thái chưa tắt hết", lines);
      return;
    }
    finish("Xuất bản xong", lines);
  }

  /** Tóm tắt sau Xuất bản. Chỉ liệt kê các mục đã xuất bản hoặc lỗi. (Chỉnh bởi Grok Bot (Coder) — 15/12/2026) */
  function publishDoneLines(results) {
    const pure = window.MintAdminPure;
    if (pure && typeof pure.publishSummaryLines === "function") return pure.publishSummaryLines(results);
    return (Array.isArray(results) ? results : []).map((row) => ({
      text:
        row.state === "failed"
          ? `Thay đổi ở ${row.label} chưa xuất bản được, có lỗi.`
          : row.state === "pending"
            ? `Thay đổi ở ${row.label} chưa được xuất bản.`
            : row.state === "noop"
              ? `Mục ${row.label} không còn nháp — không chép thêm.`
              : `Thay đổi ở ${row.label} đã được xuất bản`,
      tone:
        row.state === "failed" ? "warn" : row.state === "pending" || row.state === "noop" ? "info" : "ok",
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

  /** Chờ GET /api/publish báo các mục vừa xuất bản hết changed (nhãn + menu). */
  async function waitSectionsCleared(s, sectionIds) {
    const pending = new Set((sectionIds || []).filter(Boolean));
    if (!pending.size) return { ok: true };
    const started = Date.now();
    while (pending.size && Date.now() - started < PUBLISH_STATUS_CLEAR_MS) {
      try {
        const res = await fetch(`${apiBase()}/publish?t=${Date.now()}`, {
          headers: { Authorization: `Bearer ${s.accessToken}` },
          cache: "no-store",
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && Array.isArray(data.sections)) {
          for (const id of [...pending]) {
            const row = data.sections.find((section) => section.id === id);
            if (!row || !row.changed) pending.delete(id);
          }
        }
      } catch (error) {
        /* retry */
      }
      if (!pending.size) return { ok: true };
      await sleep(PUBLISH_POLL_MS);
    }
    return { ok: false, stillDirty: [...pending] };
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
  window.MintPublish = { refresh, open, close: cancelPublish, changedSections, status: () => status };
  onSessionChange();
})();
