/**
 * Menu Bảo trì (sau Xuất bản). Chỉ chạy khi admin chọn — không tự chạy sau login hay sau xuất bản.
 * Bảo trì chỉ bản Khách. Còn bản nháp → một câu hỏi trong khung busy: Tiếp tục bỏ nháp rồi bảo trì, hoặc Hủy.
 * Mọi bước, câu hỏi và kết quả nằm trong một khung busy; bước và kết quả dạng gạch đầu dòng. Xuất bản chỉ sáng khi có mục được phục hồi vào Nháp.
 * (Chỉnh bởi Grok Bot (Coder) — 14/12/2026, bảo trì chạy tay)
 */
(function () {
  const cfg = () => window.MINT_ADMIN_CONFIG || {};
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

  async function api(path, method, body) {
    const s = session();
    if (!s) return { ok: false, status: 401, data: {} };
    const res = await fetch(apiBase() + path + (method === "GET" ? "?t=" + Date.now() : ""), {
      method,
      headers: {
        Authorization: "Bearer " + s.accessToken,
        "Content-Type": "application/json",
      },
      body: method === "GET" ? undefined : JSON.stringify(body || {}),
      cache: "no-store",
    });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
  }

  /*
   * Bảo trì chỉ dùng một overlay: khung busy của admin.
   * Kiểm tra bản nháp → câu hỏi bỏ nháp + xác nhận lần 2 ngay trong busy → các bước → kết quả + Đóng.
   * (Chỉnh bởi Grok Bot (Coder) — 15/12/2026, Bảo trì một overlay)
   */
  const CHECK_STEP = "Kiểm tra bản nháp";

  function cancel() {
    const a = admin();
    if (a && a.closeBusy) a.closeBusy();
    running = false;
  }

  /** Hiện câu hỏi / lỗi trong khung busy. Không có showBusyPrompt thì đóng busy. */
  function promptBusy(opts) {
    const a = admin();
    if (a && a.showBusyPrompt) a.showBusyPrompt(opts);
    else cancel();
  }

  function closeButton() {
    return [{ label: "Đóng", primary: true, onClick: cancel }];
  }

  function workerMissing() {
    promptBusy({
      title: "Bảo trì chưa xong",
      text: "Worker chưa có chức năng Bảo trì mới. Cần cập nhật Worker, merge vào main, rồi thử lại.",
      buttons: closeButton(),
    });
  }

  async function setSteps(steps, index) {
    const a = admin();
    if (a && a.beginBusySteps) await a.beginBusySteps(steps, "Đang bảo trì", { bullets: true });
    if (a && a.setBusyStep && index > 0) a.setBusyStep(index);
  }

  async function open() {
    const a = admin();
    if (running || (a && a.isBusy && a.isBusy())) return;
    const s = session();
    if (!s || !s.canWrite) return;
    if (typeof window.closeSiteNav === "function") window.closeSiteNav();
    running = true;
    await setSteps([CHECK_STEP], 0);
    let status;
    try {
      status = await api("/maintenance", "GET");
    } catch (error) {
      status = { ok: false, status: 0, data: {} };
    }
    if (status.status === 404 || status.status === 405) return workerMissing();
    if (!status.ok) {
      promptBusy({
        title: "Bảo trì chưa xong",
        text: "Không kiểm tra được bản nháp, lỗi " + (status.status || "mạng") + ". Thử lại sau.",
        buttons: closeButton(),
      });
      return;
    }
    const drafts = Number(status.data.drafts) || 0;
    if (drafts > 0) {
      /* Một câu hỏi duy nhất, không liệt kê mục, không xác nhận lần 2. (Chỉnh bởi Grok Bot (Coder) — 15/12/2026) */
      promptBusy({
        title: "Bảo trì trang web",
        lines: [
          "Trang có nội dung nháp chưa xuất bản.",
          "Bảo trì sẽ hủy bỏ các nội dung này.",
          "Bạn có muốn tiếp tục bảo trì?",
        ],
        buttons: [
          { label: "Tiếp tục", primary: true, data: "data-maint-continue", onClick: () => runMaintenance(true) },
          { label: "Hủy", danger: true, onClick: cancel, data: "data-maint-cancel" },
        ],
      });
      return;
    }
    await runMaintenance(false);
  }

  /* Bảo trì theo bước: ảnh hoạt động → bài viết → bộ đếm, mỗi bước một POST { phase }.
   Worker cũ bỏ qua body và chạy gộp, trả kết quả không có `phase`: khi đó coi là đã chạy đủ,
   ba bước cùng tick, kết quả lấy từ lần chạy gộp đó, không gọi thêm.
   (Chỉnh bởi Grok Bot (Coder) — 16/12/2026, Bảo trì theo bước) */
  const PHASES = [
    { id: "photos", label: "Bảo trì ảnh hoạt động" },
    { id: "essays", label: "Bảo trì bài viết" },
    { id: "counters", label: "Kiểm tra bộ đếm" },
  ];

  function summaryOf(pure, report, discarded) {
    return pure && pure.maintenanceSummaryLines
      ? pure.maintenanceSummaryLines(report, { discarded })
      : [{ text: "Bảo trì xong.", tone: "ok" }];
  }

  async function runMaintenance(discard) {
    const a = admin();
    const pure = window.MintAdminPure;
    const head = discard ? [CHECK_STEP, DISCARD_STEP] : [CHECK_STEP];
    const steps = head.concat(PHASES.map((p) => p.label));
    const firstPhase = head.length;
    await setSteps(steps, 1);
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
        if (a && a.setBusyStep) a.setBusyStep(2);
      }
      const merged = { photos: {}, essays: {}, counters: [] };
      let restored = false;
      for (let i = 0; i < PHASES.length; i += 1) {
        const phase = PHASES[i];
        if (a && a.setBusyStep) a.setBusyStep(firstPhase + i);
        const res = await api("/maintenance/run", "POST", { phase: phase.id });
        if (res.status === 404 || res.status === 405) throw new Error("worker_missing");
        if (res.status === 409) throw new Error(res.data.error === "reset_running" ? "reset_running" : "draft_exists");
        if (!res.ok) throw new Error(res.data.error || "maintenance_failed");
        if (res.data.phase !== phase.id) {
          /* Không có `phase` trả về: Worker cũ đã chạy gộp cả ba phần trong lần gọi này. */
          const lines = summaryOf(pure, res.data, discarded);
          if (a && a.setBusyStep) a.setBusyStep(steps.length);
          finish("Bảo trì xong", lines, discarded || Boolean(res.data.restored));
          return;
        }
        if (phase.id === "photos") merged.photos = res.data.photos || {};
        if (phase.id === "essays") merged.essays = res.data.essays || {};
        if (phase.id === "counters") merged.counters = Array.isArray(res.data.counters) ? res.data.counters : [];
        restored = restored || Boolean(res.data.restored);
      }
      if (a && a.setBusyStep) a.setBusyStep(steps.length);
      finish("Bảo trì xong", summaryOf(pure, merged, discarded), discarded || restored);
    } catch (error) {
      /* Bước đang chạy hiện ✕ lỗi; các bước sau vẫn chờ. (Chỉnh bởi Grok Bot (Coder) — 16/12/2026, busy thống nhất) */
      if (a && a.markBusyStepError) a.markBusyStepError();
      const code = String((error && error.message) || "");
      const lines = [];
      if (code === "worker_missing") lines.push({ text: "Worker chưa có chức năng Bảo trì mới, cần merge vào main.", tone: "warn" });
      else if (code === "draft_exists") lines.push({ text: "Vẫn còn bản nháp nên chưa bảo trì. Thử lại.", tone: "warn" });
      else if (code === "reset_running") lines.push({ text: "Đang có lần Backup hoặc Reset chưa xong. Thử lại sau.", tone: "warn" });
      else lines.push({ text: "Bảo trì lỗi: " + (code || "mạng") + ". Thử lại sau.", tone: "warn" });
      if (discarded) lines.push({ text: "Bản nháp đã bị bỏ, một phần hoặc toàn bộ.", tone: "info" });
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
    /* Kết quả dạng gạch đầu dòng, không đánh số. (Chỉnh bởi Grok Bot (Coder) — 15/12/2026) */
    if (a && a.showBusySummary) a.showBusySummary(title, lines, { onClose: done, ordered: false });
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
