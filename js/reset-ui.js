/**
 * Menu Admin sau Logout → menu con: Bảo trì, Xuất bản, Danger zone.
 * Admin hiện với mọi admin canWrite; Danger zone chỉ admin full quyền, Worker cũng chặn 403.
 * Danger zone: khung busy 3 nút Backup xanh, Restore cam chưa làm, Reset đỏ.
 * Backup / Reset: hỏi "Bạn có muốn tiếp tục không?" Yes / No → chọn mục → chạy ngay.
 * (Chỉnh bởi Grok Bot (Coder) — 16/12/2026, Danger zone)
 */
(function () {
  const cfg = () => window.MINT_ADMIN_CONFIG || {};
  /* Thứ tự trên trang, điền theo cột: cột trái từ trên xuống, rồi cột phải. */
  const SECTIONS = [
    { id: "home", label: "Home" },
    { id: "intro", label: "Lời giới thiệu" },
    { id: "photos", label: "Ảnh hoạt động" },
    { id: "schedule", label: "Lịch học" },
    { id: "news", label: "Thông báo" },
    { id: "essays", label: "Bài viết" },
    { id: "bot", label: "Mint bot" },
  ];
  let running = false;
  let backups = {};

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

  function canWriteAdmin(s) {
    return Boolean(s && s.canWrite && s.accessToken);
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

  /* —— Menu Admin —— */
  function submenu() {
    return document.querySelector("[data-admin-submenu]");
  }

  function setSubmenu(open) {
    const sub = submenu();
    const toggle = document.querySelector("[data-admin-menu-toggle]");
    if (!sub || !toggle) return;
    sub.hidden = !open;
    toggle.setAttribute("aria-expanded", String(Boolean(open)));
    const li = document.querySelector("[data-admin-menu-item]");
    if (li) li.classList.toggle("is-open", Boolean(open));
  }

  function applyMenu() {
    const s = session();
    const item = document.querySelector("[data-admin-menu-item]");
    if (item) item.hidden = !canWriteAdmin(s);
    const dz = document.querySelector("[data-danger-item]");
    if (dz) dz.hidden = !fullAdmin(s);
    if (!canWriteAdmin(s)) setSubmenu(false);
  }

  const menuToggle = document.querySelector("[data-admin-menu-toggle]");
  if (menuToggle) {
    const handler = (event) => {
      if (event && event.preventDefault) event.preventDefault();
      if (event && event.stopPropagation) event.stopPropagation();
      const sub = submenu();
      setSubmenu(Boolean(sub && sub.hidden));
    };
    if (typeof bindActivate === "function") bindActivate(menuToggle, handler);
    else menuToggle.addEventListener("click", handler);
  }
  document.addEventListener("click", (event) => {
    const item = document.querySelector("[data-admin-menu-item]");
    if (item && !item.contains(event.target)) setSubmenu(false);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") setSubmenu(false);
  });
  const sub = submenu();
  if (sub) {
    sub.addEventListener("click", (event) => {
      if (event.target.closest("a")) setSubmenu(false);
    });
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
    promptBusy({ title: "Danger zone", text, buttons: [{ label: "Đóng", onClick: cancel }] });
  }

  function missingText(status) {
    if (status === 404 || status === 405) return "Worker chưa có Danger zone, cần merge vào main rồi thử lại.";
    if (status === 403) return "Chỉ admin full quyền được dùng Danger zone.";
    return "Không kiểm tra được trạng thái, lỗi " + (status || "mạng") + ". Thử lại sau.";
  }

  async function open() {
    const a = admin();
    if (running || (a && a.isBusy && a.isBusy())) return;
    if (!fullAdmin(session())) return;
    if (typeof window.closeSiteNav === "function") window.closeSiteNav();
    running = true;
    if (a && a.beginBusySteps) await a.beginBusySteps(["Kiểm tra trạng thái"], "Danger zone", { bullets: true });
    let status;
    try {
      status = await api("/admin/reset", "GET");
    } catch (error) {
      status = { ok: false, status: 0, data: {} };
    }
    if (!status.ok) return fail(missingText(status.status));
    backups = status.data.backups || {};
    if (status.data.running) return resumePrompt(status.data);
    zone();
  }

  function resumePrompt(data) {
    const backup = data.mode === "backup";
    promptBusy({
      title: backup ? "Backup chưa xong" : "Reset chưa xong",
      danger: !backup,
      lines: [backup ? "Lần Backup trước dừng giữa chừng." : "Lần Reset trước dừng giữa chừng.", "Trong lúc này trang không nhận lệnh ghi khác.", "Chạy tiếp để hoàn tất?"],
      bullets: (data.sections || []).map(sectionLabel),
      buttons: [
        { label: "Chạy tiếp", primary: true, tone: backup ? "green" : "red", data: "data-dz-resume", onClick: () => run(backup ? "backup" : "reset", data.sections || [], true) },
        { label: "Hủy", onClick: cancel, data: "data-dz-cancel" },
      ],
    });
  }

  /** 3 nút. */
  function zone() {
    promptBusy({
      title: "Danger zone",
      lines: ["Backup chỉ lưu bản Khách của mỗi mục. Reset xóa sạch mục được chọn, cả Nháp lẫn Khách.", "Restore chưa làm."],
      buttons: [
        { label: "Backup", data: "data-dz-backup", onClick: () => ask("backup") },
        { label: "Restore", data: "data-dz-restore", onClick: () => {} },
        { label: "Reset", data: "data-dz-reset", onClick: () => ask("reset") },
        { label: "Đóng", onClick: cancel, data: "data-dz-close" },
      ],
    });
    const restore = document.querySelector("[data-dz-restore]");
    if (restore) {
      restore.disabled = true;
      restore.setAttribute("aria-disabled", "true");
      restore.title = "Restore chưa làm";
    }
  }

  /** Xác nhận trước khi chọn mục. */
  function ask(mode) {
    promptBusy({
      title: mode === "backup" ? "Backup" : "Reset",
      danger: mode === "reset",
      lines: ["Bạn có muốn tiếp tục không?"],
      buttons: [
        { label: "Yes", primary: true, tone: mode === "backup" ? "green" : "red", data: "data-dz-yes", onClick: () => choose(mode) },
        { label: "No", onClick: cancel, data: "data-dz-no" },
      ],
    });
  }

  function backupTimeText(id) {
    const b = backups && backups[id];
    if (!b || !b.at) return "chưa có";
    const d = new Date(new Date(b.at).getTime() + 7 * 60 * 60 * 1000);
    const p = (n) => String(n).padStart(2, "0");
    return p(d.getUTCDate()) + "/" + p(d.getUTCMonth() + 1) + "/" + d.getUTCFullYear() + " " + p(d.getUTCHours()) + ":" + p(d.getUTCMinutes());
  }

  /** Chọn mục. Nút hành động chạy ngay, Hủy đóng về trang. */
  function choose(mode) {
    const backup = mode === "backup";
    const box = document.createElement("div");
    box.className = "reset-pick" + (backup ? " reset-pick--backup" : "");
    box.setAttribute("data-dz-pick", mode);
    box.style.setProperty("--reset-rows", String(Math.ceil(SECTIONS.length / 2)));
    for (const sec of SECTIONS) {
      const label = document.createElement("label");
      label.className = "reset-pick__row";
      const input = document.createElement("input");
      input.type = "checkbox";
      input.value = sec.id;
      input.checked = false;
      input.setAttribute("data-reset-section", sec.id);
      const span = document.createElement("span");
      span.textContent = sec.label;
      label.append(input, span);
      if (backup) {
        const t = document.createElement("small");
        t.className = "reset-pick__time";
        t.textContent = backupTimeText(sec.id);
        label.append(t);
      }
      box.append(label);
    }
    const err = document.createElement("p");
    err.className = "reset-pick__error";
    err.hidden = true;
    err.textContent = "Chọn ít nhất một mục.";
    box.append(err);
    const go = () => {
      const ids = [...box.querySelectorAll("input[data-reset-section]")].filter((el) => el.checked).map((el) => el.value);
      if (!ids.length) {
        err.hidden = false;
        return;
      }
      if (mode === "backup") checkDraftsBeforeBackup(ids);
      else run(mode, ids, false);
    };
    promptBusy({
      title: backup ? "Backup" : "Reset",
      danger: !backup,
      lines: backup
        ? ["Chọn mục cần sao lưu. Mỗi mục chỉ giữ một bản, bản mới thay bản cũ.", "Giờ cạnh mỗi mục là lần sao lưu gần nhất."]
        : ["Chọn mục cần Reset. Reset xóa sạch cả Nháp lẫn Khách, bộ đếm về số đầu. Không hoàn tác."],
      content: box,
      buttons: [
        backup
          ? { label: "Backup", primary: true, data: "data-dz-run-backup", onClick: go }
          : { label: "Reset", primary: true, danger: true, data: "data-dz-run-reset", onClick: go },
        { label: "Hủy", onClick: cancel, data: "data-dz-cancel" },
      ],
    });
  }

  /*
   * Backup chỉ chạy khi không còn bản nháp nào trên trang, bất kỳ mục nào, giống Bảo trì.
   * Bước đầu: Kiểm tra bản nháp, một bước nên chữ thường, không dấu đầu dòng, không đậm.
   * Kiểm tra bằng GET /maintenance, cùng nguồn đếm nháp với Bảo trì, nên Worker cũ cũng trả lời được.
   * Còn nháp: báo Xuất bản trước, không chạy Backup. Worker trả 409 drafts_exist thì cũng báo như vậy.
   * Không kiểm tra được thì vẫn gọi Backup để Worker tự quyết.
   * (Chỉnh bởi Grok Bot (Coder) — 16/12/2026, Backup chặn khi còn nháp)
   */
  const DRAFTS_TEXT = "Còn bản nháp chưa xuất bản. Hãy Xuất bản trước rồi Backup lại.";

  function draftsBlocked() {
    promptBusy({
      title: "Backup chưa chạy",
      text: DRAFTS_TEXT,
      buttons: [{ label: "Đóng", onClick: cancel, data: "data-dz-close" }],
    });
  }

  async function checkDraftsBeforeBackup(ids) {
    const a = admin();
    if (a && a.beginBusySteps) await a.beginBusySteps(["Kiểm tra bản nháp"], "Đang Backup", { bullets: true });
    let status;
    try {
      status = await api("/maintenance", "GET");
    } catch (error) {
      status = { ok: false, status: 0, data: {} };
    }
    if (status.ok && Number(status.data.drafts) > 0) {
      draftsBlocked();
      return;
    }
    await run("backup", ids, false);
  }

  async function run(mode, ids, resume) {
    const a = admin();
    const backup = mode === "backup";
    const steps = [backup ? "Sao lưu các mục đã chọn" : "Xóa sạch Nháp và Khách, đặt lại bộ đếm"];
    if (a && a.beginBusySteps) await a.beginBusySteps(steps, backup ? "Đang Backup" : "Đang Reset", { bullets: true });
    let res;
    try {
      res = resume
        ? await api("/admin/reset/step", "POST", {})
        : backup
          ? await api("/admin/backup", "POST", { sections: ids, confirm: "BACKUP" })
          : await api("/admin/reset", "POST", { sections: ids, confirm: "RESET" });
      for (let guard = 0; res.ok && !res.data.done && guard < 5000; guard += 1) {
        res = await api("/admin/reset/step", "POST", {});
      }
    } catch (error) {
      res = { ok: false, status: 0, data: { error: "network" } };
    }
    if (res.ok && res.data.done && a && a.setBusyStep) a.setBusyStep(steps.length);
    const pure = window.MintAdminPure;
    const lines =
      pure && pure.dangerSummaryLines
        ? pure.dangerSummaryLines(res.data, { status: res.status, mode })
        : [{ text: res.ok ? "Xong." : "Lỗi.", tone: res.ok ? "ok" : "warn" }];
    if (backup && res.status === 409 && res.data && res.data.error === "drafts_exist") {
      draftsBlocked();
      return;
    }
    const ok = Boolean(res.ok && res.data.done && !res.data.failed);
    if (!ok && a && a.markBusyStepError) a.markBusyStepError();
    const title = backup ? (ok ? "Backup xong" : "Backup chưa xong") : ok ? "Reset xong" : "Reset chưa xong";
    const reload = Boolean(!backup && ok);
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

  const link = document.querySelector("[data-danger-open]");
  if (link) {
    const handler = (event) => {
      if (event && event.preventDefault) event.preventDefault();
      open();
    };
    if (typeof bindActivate === "function") bindActivate(link, handler);
    else link.addEventListener("click", handler);
  }
  window.addEventListener("mint-admin-change", applyMenu);
  window.MintReset = { open, applyMenu, setSubmenu };
  applyMenu();
})();
