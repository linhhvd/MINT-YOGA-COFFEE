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

  /*
   * Kết quả Bảo trì theo ba trường hợp, để người dùng biết có phải kiểm tra ngay không:
   * lỗi → tiêu đề đỏ, bước nào lỗi, bước nào đã xong, phần trước đã đưa gì vào Nháp, việc cần làm;
   * xong mà có mục mới trong Nháp → tiêu đề màu chú ý, số mục theo mục, nhắc kiểm tra và Xuất bản, nút Xuất bản;
   * xong sạch → tiêu đề Bảo trì xong, không cần làm gì thêm.
   * Số mục trong Nháp lấy từ draftCounts của Worker. Worker cũ không có draftCounts: suy từ photos.restored
   * và essays.restored, đúng các dòng kết quả Đã phục hồi … vào Nháp. Không suy được thì nhắc kiểm tra Nháp.
   * (Chỉnh bởi Grok Bot (Coder) — 16/12/2026, kết quả Bảo trì)
   */
  function draftCountsOf(data) {
    const d = data || {};
    const list = (v) => (Array.isArray(v) ? v.length : null);
    if (d.draftCounts && typeof d.draftCounts === "object") {
      return { photos: Number(d.draftCounts.photos) || 0, essays: Number(d.draftCounts.essays) || 0, known: true };
    }
    const photos = d.photos ? list(d.photos.restored) : null;
    const essays = d.essays ? list(d.essays.restored) : null;
    if (photos == null && essays == null) return { photos: 0, essays: 0, known: false, restored: Boolean(d.restored) };
    return { photos: photos || 0, essays: essays || 0, known: true };
  }

  function addCounts(total, part) {
    total.photos += part.photos;
    total.essays += part.essays;
    if (!part.known) {
      total.known = false;
      if (part.restored) total.restoredUnknown = true;
    }
  }

  function hasDrafts(total) {
    return total.photos + total.essays > 0 || Boolean(total.restoredUnknown);
  }

  function draftLines(total, prefix) {
    const lines = [];
    if (total.photos > 0) lines.push({ text: prefix + "Ảnh hoạt động: " + total.photos + " năm được thêm vào danh sách năm trong Nháp", tone: "warn" });
    if (total.essays > 0) lines.push({ text: prefix + "Bài viết: " + total.essays + " bài được phục hồi vào Nháp", tone: "warn" });
    if (total.photos + total.essays === 0 && total.restoredUnknown) lines.push({ text: prefix + "Có mục được phục hồi vào Nháp", tone: "warn" });
    if (total.photos + total.essays === 0 && !total.restoredUnknown && !total.known) lines.push({ text: "Hãy kiểm tra mục Nháp để xem Bảo trì có đưa gì vào đó không", tone: "warn" });
    return lines;
  }

  function errorDetail(code, status) {
    if (code === "worker_missing") return "Worker chưa có chức năng Bảo trì mới, cần merge vào main.";
    if (code === "draft_exists") return "Vẫn còn bản nháp nên chưa bảo trì.";
    if (code === "reset_running") return "Đang có lần Backup hoặc Reset chưa xong.";
    if (code === "discard_incomplete") return "Bỏ bản nháp chưa xong sau nhiều lần gọi.";
    if (code === "maintenance_failed") return "Worker báo Bảo trì lỗi.";
    if (!status) return "Mất kết nối tới Worker hoặc Worker không trả lời.";
    return "Worker báo lỗi " + code + ".";
  }

  async function runMaintenance(discard) {
    const a = admin();
    const pure = window.MintAdminPure;
    const head = discard ? [CHECK_STEP, DISCARD_STEP] : [CHECK_STEP];
    const steps = head.concat(PHASES.map((p) => p.label));
    const firstPhase = head.length;
    await setSteps(steps, 1);
    let discarded = false;
    let current = 1;
    const doneLabels = [CHECK_STEP];
    const drafts = { photos: 0, essays: 0, known: true, restoredUnknown: false };
    try {
      if (discard) {
        current = 1;
        let done = false;
        for (let guard = 0; !done && guard < 100; guard += 1) {
          const res = await api("/maintenance/discard-drafts", "POST");
          if (res.status === 404 || res.status === 405) throw new Error("worker_missing");
          if (!res.ok) {
            const err = new Error(res.data.error || "discard_failed");
            err.status = res.status;
            throw err;
          }
          discarded = true;
          done = Boolean(res.data.done);
        }
        if (!done) throw new Error("discard_incomplete");
        doneLabels.push(DISCARD_STEP);
        current = 2;
        if (a && a.setBusyStep) a.setBusyStep(2);
      }
      const merged = { photos: {}, essays: {}, counters: [] };
      for (let i = 0; i < PHASES.length; i += 1) {
        const phase = PHASES[i];
        current = firstPhase + i;
        if (a && a.setBusyStep) a.setBusyStep(current);
        let res;
        try {
          res = await api("/maintenance/run", "POST", { phase: phase.id });
        } catch (netError) {
          const err = new Error("network");
          err.status = 0;
          throw err;
        }
        if (res.status === 404 || res.status === 405) throw new Error("worker_missing");
        if (res.status === 409) throw new Error(res.data.error === "reset_running" ? "reset_running" : "draft_exists");
        if (!res.ok) {
          const err = new Error(res.data.error || "maintenance_failed");
          err.status = res.status;
          throw err;
        }
        if (res.data.phase !== phase.id) {
          /* Không có phase trả về: Worker cũ đã chạy gộp cả ba phần trong lần gọi này. */
          if (a && a.setBusyStep) a.setBusyStep(steps.length);
          showResult(pure, res.data, draftCountsOf(res.data), discarded);
          return;
        }
        if (phase.id === "photos") merged.photos = res.data.photos || {};
        if (phase.id === "essays") merged.essays = res.data.essays || {};
        if (phase.id === "counters") merged.counters = Array.isArray(res.data.counters) ? res.data.counters : [];
        addCounts(drafts, draftCountsOf(res.data));
        doneLabels.push(phase.label);
      }
      if (a && a.setBusyStep) a.setBusyStep(steps.length);
      showResult(pure, merged, drafts, discarded);
    } catch (error) {
      /* Bước đang chạy hiện lỗi; các bước sau vẫn chờ. (Chỉnh bởi Grok Bot (Coder) — 16/12/2026, busy thống nhất) */
      if (a && a.markBusyStepError) a.markBusyStepError();
      const code = String((error && error.message) || "");
      const failedLabel = steps[current] || steps[steps.length - 1];
      const lines = [{ text: "Bước lỗi: " + failedLabel, tone: "warn" }];
      lines.push({ text: "Lỗi: " + errorDetail(code, error && error.status), tone: "warn" });
      lines.push({ text: "Đã xong trước đó: " + doneLabels.join(", "), tone: "info" });
      if (hasDrafts(drafts)) {
        lines.push(...draftLines(drafts, "Bước trước đã đưa vào Nháp, "));
      }
      if (discarded) lines.push({ text: "Bản nháp cũ đã bị bỏ, một phần hoặc toàn bộ", tone: "info" });
      const needCheck = hasDrafts(drafts);
      lines.push({
        text: needCheck
          ? "Việc cần làm: kiểm tra mục Nháp và Xuất bản các mục đó, rồi chạy lại Bảo trì"
          : "Việc cần làm: kiểm tra mục Nháp, rồi chạy lại Bảo trì",
        tone: "warn",
      });
      finish("Bảo trì chưa xong", lines, discarded || needCheck, { titleTone: "error", publish: needCheck });
    }
  }

  function showResult(pure, report, counts, discarded) {
    let lines = summaryOf(pure, report, discarded);
    if (hasDrafts(counts) || !counts.known) {
      /* Các dòng số mục bên dưới đã nói việc phục hồi vào Nháp, bỏ dòng lặp và dòng Không có lỗi. */
      lines = lines.filter((l) => !/^Đã phục hồi .* vào Nháp$/.test(l.text) && !(!counts.known && l.text === "Không có lỗi"));
      const extra = draftLines(counts, "");
      if (hasDrafts(counts)) extra.push({ text: "Hãy kiểm tra các mục này trong Nháp rồi Xuất bản", tone: "warn" });
      finish("Bảo trì xong, có mục mới trong Nháp", extra.concat(lines), true, { titleTone: "attention", publish: true });
      return;
    }
    finish("Bảo trì xong, không cần làm gì thêm", lines, discarded, {});
  }

  function finish(title, lines, reload, opts) {
    const a = admin();
    const o = opts || {};
    const done = () => {
      running = false;
      if (reload) window.location.reload();
      else if (window.MintPublish && window.MintPublish.refresh) window.MintPublish.refresh().catch(() => {});
    };
    const buttons = [];
    if (o.publish && window.MintPublish && typeof window.MintPublish.open === "function") {
      buttons.push({
        label: "Xuất bản",
        primary: true,
        data: "data-maint-publish",
        onClick: async () => {
          running = false;
          if (reload) {
            try { sessionStorage.setItem("mint.maint.openPublish", "1"); } catch (error) {}
            window.location.reload();
            return;
          }
          try { await window.MintPublish.refresh(); } catch (error) {}
          window.MintPublish.open();
        },
      });
    }
    /* Kết quả dạng gạch đầu dòng, không đánh số. (Chỉnh bởi Grok Bot (Coder) — 15/12/2026) */
    if (a && a.showBusySummary) a.showBusySummary(title, lines, { onClose: done, ordered: false, titleTone: o.titleTone, buttons });
    else done();
  }

  /* Sau khi bấm Xuất bản ở kết quả Bảo trì, trang tải lại để thấy nội dung mới rồi mở Xuất bản. */
  function openPublishAfterReload() {
    let want = false;
    try {
      want = sessionStorage.getItem("mint.maint.openPublish") === "1";
      if (want) sessionStorage.removeItem("mint.maint.openPublish");
    } catch (error) {}
    if (!want || !window.MintPublish || typeof window.MintPublish.open !== "function") return;
    Promise.resolve(window.MintPublish.refresh ? window.MintPublish.refresh() : null)
      .catch(() => {})
      .then(() => window.MintPublish.open());
  }
  window.addEventListener("load", () => setTimeout(openPublishAfterReload, 300));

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
