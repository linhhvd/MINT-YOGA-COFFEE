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
    if (!status.ok) {
      /* Không kiểm tra được bản nháp: bước kiểm tra đỏ ngay trong khung busy. */
      const line = status.status === 404 || status.status === 405 ? "Máy chủ chưa có Bảo trì, chưa chạy" : failLine("check", status.status);
      showStepsResult("Bảo trì dừng", { failed: { index: 0, line } }, false);
      return;
    }
    const drafts = Number(status.data.drafts) || 0;
    if (drafts > 0) {
      /* Một câu hỏi duy nhất, không liệt kê mục, không xác nhận lần 2. (Chỉnh bởi Grok Bot (Coder) — 15/12/2026) */
      promptBusy({
        title: "Bảo trì trang web",
        dzTone: "restore",
        lines: [
          "Trang có nội dung nháp chưa xuất bản.",
          "Bảo trì sẽ hủy bỏ các nội dung này.",
          "Bạn có muốn tiếp tục bảo trì?",
        ],
        buttons: [
          {
            label: "Tiếp tục",
            primary: true,
            tone: "orange",
            data: "data-maint-continue",
            onClick: () => runMaintenance(true),
          },
          { label: "Hủy", onClick: cancel, data: "data-maint-cancel" },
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

  /*
   * Kết quả Bảo trì nằm ngay trong khung busy, không có khung kết quả riêng:
   * chạy xong thì tiêu đề "Bảo trì xong". Bước không có vấn đề: ✓ xanh. Bước tìm thấy vấn đề dữ liệu:
   * ✕ đỏ, chữ đỏ, ngay dưới bước là dòng ngắn đỏ "<vấn đề>, <đã xử lý thế nào>" theo đúng việc code làm.
   * Chỉ có nút Đóng. Một bước không chạy xong vì lỗi mạng hoặc máy chủ: bước đó đỏ, các bước sau vẫn chờ,
   * tiêu đề "Bảo trì dừng".
   * (Chỉnh bởi Grok Bot (Coder) — 16/12/2026, kết quả Bảo trì ngay trong busy)
   */
  function countNames(rows) {
    return (Array.isArray(rows) ? rows : []).reduce((n, row) => n + (row && Array.isArray(row.names) ? row.names.length : 0), 0);
  }

  function len(v) {
    return Array.isArray(v) ? v.length : 0;
  }

  function n(count, word) {
    return count > 1 ? count + " " + word : word.charAt(0).toUpperCase() + word.slice(1);
  }

  function photoIssueLines(photos) {
    const p = photos || {};
    const out = [];
    const del = countNames(p.deleted);
    if (del) out.push(n(del, "file ảnh thừa") + ", đã xóa");
    if (len(p.restored)) out.push(n(len(p.restored), "năm thiếu trong danh sách năm") + ", đã đưa vào nháp");
    const lostList = (Array.isArray(p.notFound) ? p.notFound : []).filter((row) => row && row.noList).length;
    const lostFiles = len(p.notFound) - lostList;
    if (lostFiles) out.push(n(lostFiles, "năm có ảnh bị mất") + ", không làm gì");
    if (lostList) out.push(n(lostList, "danh sách năm bị mất") + ", không làm gì");
    if (len(p.keptNoList)) out.push(n(len(p.keptNoList), "năm mất danh sách") + ", giữ ảnh, không làm gì");
    const kept = countNames(p.keptDraft);
    if (kept) out.push(n(kept, "file ảnh ngoài danh sách") + ", nháp còn dùng, chưa xóa");
    const odd = countNames(p.invalidFiles);
    if (odd) out.push(n(odd, "file lạ trong thư mục ảnh") + ", không làm gì");
    if (len(p.synced)) out.push("Lệch dữ liệu R2 và KV, đã đồng bộ");
    return out;
  }

  function essayIssueLines(essays) {
    const e = essays || {};
    const out = [];
    const restored = Array.isArray(e.restored) ? e.restored : [];
    const byKind = (kind) => restored.filter((row) => row && row.kind === kind).length;
    const orphan = byKind("orphan");
    const missingMeta = byKind("missingMeta");
    const extra = byKind("extraFiles");
    const other = restored.length - orphan - missingMeta - extra;
    if (orphan) out.push(n(orphan, "bài viết mất trong danh sách") + ", đã đưa vào nháp");
    if (missingMeta) out.push(n(missingMeta, "bài viết mất thông tin") + ", đã đưa vào nháp");
    if (extra) out.push(n(extra, "bài viết có file thừa") + ", đã đưa vào nháp");
    if (other) out.push(n(other, "bài viết cần phục hồi") + ", đã đưa vào nháp");
    if (len(e.leftoverMeta)) out.push(n(len(e.leftoverMeta), "thông tin bài viết thừa") + ", đã xóa");
    const lost = Array.isArray(e.notFound) ? e.notFound : [];
    const lostFiles = lost.filter((row) => !(row && Array.isArray(row.missing) && row.missing.length === 0)).length;
    const empty = lost.length - lostFiles;
    if (lostFiles) out.push(n(lostFiles, "bài viết mất file") + ", không làm gì");
    if (empty) out.push(n(empty, "bài viết mất file và thông tin") + ", không làm gì");
    if (e.indexFixed && e.indexFixed.nextId) out.push("Sai số bài kế tiếp, đã sửa");
    if (len(e.hiddenPruned)) out.push(n(len(e.hiddenPruned), "bài ẩn không còn trên trang") + ", đã dọn");
    const odd = countNames(e.invalidFiles);
    if (odd) out.push(n(odd, "file lạ trong thư mục bài") + ", không làm gì");
    if (e.indexBroken) out.push("Danh sách bài viết hỏng, không làm gì");
    if (len(e.synced)) out.push("Lệch dữ liệu R2 và KV, đã đồng bộ");
    return out;
  }

  function counterIssueLines(counters) {
    const rows = Array.isArray(counters) ? counters.filter(Boolean) : [];
    const out = [];
    const lost = rows.filter((row) => row.created).length;
    const wrong = rows.length - lost;
    if (wrong) out.push(n(wrong, "bộ đếm sai") + ", đã phục hồi");
    if (lost) out.push(n(lost, "bộ đếm bị mất") + ", đã phục hồi");
    return out;
  }

  function failLine(code, status) {
    if (!status || code === "network") return "Mất mạng, chưa chạy";
    if (code === "worker_missing") return "Máy chủ chưa có Bảo trì, chưa chạy";
    if (code === "draft_exists") return "Còn bản nháp, chưa chạy";
    if (code === "reset_running") return "Đang Backup hoặc Reset, chưa chạy";
    return "Máy chủ lỗi, chưa chạy";
  }

  async function runMaintenance(discard) {
    const a = admin();
    const head = discard ? [CHECK_STEP, DISCARD_STEP] : [CHECK_STEP];
    const steps = head.concat(PHASES.map((p) => p.label));
    const firstPhase = head.length;
    await setSteps(steps, 1);
    let discarded = false;
    let current = 1;
    const issues = {};
    let restoredAny = false;
    try {
      if (discard) {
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
        current = 2;
        if (a && a.setBusyStep) a.setBusyStep(2);
      }
      const reports = {};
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
          /* Worker cũ đã chạy gộp: chia kết quả gộp về ba bước. */
          reports.photos = res.data.photos;
          reports.essays = res.data.essays;
          reports.counters = res.data.counters;
          restoredAny = restoredAny || Boolean(res.data.restored);
          break;
        }
        if (phase.id === "photos") reports.photos = res.data.photos;
        if (phase.id === "essays") reports.essays = res.data.essays;
        if (phase.id === "counters") reports.counters = res.data.counters;
        restoredAny = restoredAny || Boolean(res.data.restored);
      }
      if (a && a.setBusyStep) a.setBusyStep(steps.length);
      const photoLines = photoIssueLines(reports.photos);
      const essayLines = essayIssueLines(reports.essays);
      if (photoLines.length) issues[firstPhase] = photoLines;
      if (essayLines.length) issues[firstPhase + 1] = essayLines;
      const counterLines = counterIssueLines(reports.counters);
      if (counterLines.length) issues[firstPhase + 2] = counterLines;
      showStepsResult("Bảo trì xong", { issues }, discarded || restoredAny);
    } catch (error) {
      const code = String((error && error.message) || "");
      showStepsResult("Bảo trì dừng", { failed: { index: current, line: failLine(code, error && error.status) } }, discarded);
    }
  }

  function showStepsResult(title, opts, reload) {
    const a = admin();
    const done = () => {
      running = false;
      if (reload) window.location.reload();
      else if (window.MintPublish && window.MintPublish.refresh) window.MintPublish.refresh().catch(() => {});
    };
    if (a && a.showBusyStepsResult) a.showBusyStepsResult(title, { ...opts, onClose: done });
    else if (a && a.closeBusy) { a.closeBusy(); done(); }
    else done();
  }

  const link = menuLink();
  if (link) {
    const handler = (event) => {
      if (event && event.preventDefault) event.preventDefault();
      open();
    };
    bindActivate(link, handler, { preventDefault: true });
  }
  window.addEventListener("mint-admin-change", applyMenu);
  window.MintMaintenance = { open };
  applyMenu();
})();
