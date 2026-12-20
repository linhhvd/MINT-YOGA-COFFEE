/**
 * Menu Admin sau Logout → menu con: Bảo trì, Xuất bản, Danger zone.
 * Admin hiện với mọi admin canWrite; Danger zone chỉ admin full quyền, Worker cũng chặn 403.
 * Danger zone: khung busy 3 nút Backup xanh, Restore cam, Reset đỏ; overlay xác nhận + chọn mục cùng tone.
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
  /* Restore: Worker mới trả restore true và live = thời điểm Xuất bản của bản Khách từng mục.
     Worker cũ chưa có thì nút Restore tắt. (Chỉnh bởi Grok Bot (Coder) — 16/12/2026, Restore) */
  let restoreReady = false;
  let liveTimes = {};
  /* Mục Khách đang trống: Worker mới trả liveEmpty. Worker cũ không có thì giữ ô chọn như trước.
     (Chỉnh bởi Grok Bot (Coder) — 16/12/2026, mục trống không Backup, Reset) */
  let liveEmpty = null;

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
    bindActivate(menuToggle, handler, { preventDefault: true });
  }
  bindActivate(
    document,
    () => setSubmenu(false),
    {
      shouldHandle: (event) => {
        const item = document.querySelector("[data-admin-menu-item]");
        const subEl = submenu();
        if (!item || item.hidden || !subEl || subEl.hidden) return false;
        return !item.contains(event.target);
      },
    }
  );
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") setSubmenu(false);
  });
  const sub = submenu();
  if (sub) {
    bindActivate(sub, () => setSubmenu(false), {
      shouldHandle: (event) => Boolean(event.target.closest("a")),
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
    restoreReady = status.data.restore === true;
    liveTimes = status.data.live || {};
    liveEmpty = status.data.liveEmpty && typeof status.data.liveEmpty === "object" ? status.data.liveEmpty : null;
    if (status.data.running) return resumePrompt(status.data);
    zone();
  }

  function resumePrompt(data) {
    const mode = data.mode === "backup" ? "backup" : data.mode === "restore" ? "restore" : "reset";
    const name = modeName(mode);
    promptBusy({
      title: name + " chưa xong",
      dzTone: dzTone(mode),
      lines: ["Lần " + name + " trước dừng giữa chừng.", "Trong lúc này trang không nhận lệnh ghi khác.", "Chạy tiếp để hoàn tất?"],
      bullets: (data.sections || []).map(sectionLabel),
      buttons: [
        {
          label: "Chạy tiếp",
          primary: true,
          tone: dzYesTone(mode),
          data: "data-dz-resume",
          onClick: () => run(mode, data.sections || [], true),
        },
        { label: "Hủy", onClick: cancel, data: "data-dz-cancel" },
      ],
    });
  }

  /** 3 nút. */
  function zone() {
    promptBusy({
      title: "Danger zone",
      lines: [
        "Backup chỉ lưu bản Khách của mỗi mục. Reset xóa sạch mục được chọn, cả Nháp lẫn Khách.",
        restoreReady ? "Restore ghi đè bản Khách của mục được chọn bằng bản sao lưu." : "Restore chưa có trên máy chủ.",
      ],
      buttons: [
        { label: "Backup", data: "data-dz-backup", onClick: () => ask("backup") },
        { label: "Restore", data: "data-dz-restore", onClick: () => { if (restoreReady) ask("restore"); } },
        { label: "Reset", data: "data-dz-reset", onClick: () => ask("reset") },
        { label: "Đóng", onClick: cancel, data: "data-dz-close" },
      ],
    });
    const restore = document.querySelector("[data-dz-restore]");
    if (restore && !restoreReady) {
      restore.disabled = true;
      restore.setAttribute("aria-disabled", "true");
      restore.title = "Restore chưa có trên máy chủ";
    }
  }

  function modeName(mode) {
    return mode === "backup" ? "Backup" : mode === "restore" ? "Restore" : "Reset";
  }

  function dzTone(mode) {
    return mode === "backup" ? "backup" : mode === "restore" ? "restore" : "reset";
  }

  function dzYesTone(mode) {
    const tone = dzTone(mode);
    return tone === "backup" ? "green" : tone === "restore" ? "orange" : "red";
  }

  /** Xác nhận trước khi chọn mục. */
  function ask(mode) {
    promptBusy({
      title: modeName(mode),
      dzTone: dzTone(mode),
      lines: ["Bạn có muốn tiếp tục không?"],
      buttons: [
        {
          label: "Yes",
          primary: true,
          tone: dzYesTone(mode),
          data: "data-dz-yes",
          onClick: () => choose(mode),
        },
        { label: "No", onClick: cancel, data: "data-dz-no" },
      ],
    });
  }

  /** Giờ GMT+7 dd/mm/yyyy hh:mm; không đọc được thì chuỗi rỗng. */
  function vnTime(iso) {
    const t = new Date(iso).getTime();
    if (!iso || !Number.isFinite(t)) return "";
    const d = new Date(t + 7 * 60 * 60 * 1000);
    const p = (n) => String(n).padStart(2, "0");
    return p(d.getUTCDate()) + "/" + p(d.getUTCMonth() + 1) + "/" + d.getUTCFullYear() + " " + p(d.getUTCHours()) + ":" + p(d.getUTCMinutes());
  }

  function backupTimeText(id) {
    const b = backups && backups[id];
    if (!b || !b.at) return "chưa có";
    return vnTime(b.at) || "chưa có";
  }

  /** Restore: mục có bản sao lưu đầy đủ mới chọn được. */
  function hasBackup(id) {
    const b = backups && backups[id];
    return Boolean(b && b.complete !== false && b.at);
  }

  /** Restore: hai giờ Xuất bản để so, bản Khách và bản sao lưu. Bản cũ không có giờ Xuất bản thì không rõ. */
  function restoreTimes(id) {
    const live = vnTime(liveTimes && liveTimes[id]) || "không rõ";
    const back = hasBackup(id) ? vnTime(backups[id].publishedAt) || "không rõ" : "chưa có";
    return { live, back };
  }

  /** Chọn mục. Nút hành động chạy ngay, Hủy đóng về trang. */
  function choose(mode) {
    const backup = mode === "backup";
    const restore = mode === "restore";
    const checkEmpty = !restore && Boolean(liveEmpty);
    const box = document.createElement("div");
    box.className = "reset-pick" + (backup ? " reset-pick--backup" : "") + (restore ? " reset-pick--restore" : "");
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
      if (restore) {
        const times = restoreTimes(sec.id);
        const t = document.createElement("small");
        t.className = "reset-pick__times";
        const liveLine = document.createElement("span");
        liveLine.textContent = "Khách: " + times.live;
        liveLine.setAttribute("data-restore-live", sec.id);
        const backLine = document.createElement("span");
        backLine.textContent = "Backup: " + times.back;
        backLine.setAttribute("data-restore-backup", sec.id);
        t.append(liveLine, backLine);
        label.append(t);
        if (!hasBackup(sec.id)) {
          input.disabled = true;
          label.classList.add("is-disabled");
        }
      }
      if (checkEmpty && liveEmpty[sec.id] === true) {
        input.disabled = true;
        input.checked = false;
        label.classList.add("is-disabled");
        label.setAttribute("data-dz-empty", sec.id);
      }
      box.append(label);
    }
    const err = document.createElement("p");
    err.className = "reset-pick__error";
    err.hidden = true;
    err.textContent = "Chọn ít nhất một mục.";
    box.append(err);
    const go = () => {
      const ids = [...box.querySelectorAll("input[data-reset-section]")].filter((el) => el.checked && !el.disabled).map((el) => el.value);
      if (!ids.length) {
        err.hidden = false;
        return;
      }
      run(mode, ids, false);
    };
    const pickLines = backup
      ? ["Chọn mục cần sao lưu. Mỗi mục chỉ giữ một bản, bản mới thay bản cũ.", "Giờ cạnh mỗi mục là lần sao lưu gần nhất."]
      : restore
        ? ["Chọn mục cần Restore. Bản Khách của mục được chọn bị xóa rồi ghi lại đúng như bản sao lưu.", "So giờ Xuất bản của bản Khách và bản sao lưu. Mục chưa có bản sao lưu thì không chọn được."]
        : ["Chọn mục cần Reset. Reset xóa sạch cả Nháp lẫn Khách, bộ đếm về số đầu. Không hoàn tác."];
    if (checkEmpty && SECTIONS.some((sec) => liveEmpty[sec.id] === true)) pickLines.push("Mục đang trống thì không chọn được.");
    promptBusy({
      title: modeName(mode),
      dzTone: dzTone(mode),
      lines: pickLines,
      content: box,
      buttons: [
        backup
          ? { label: "Backup", primary: true, data: "data-dz-run-backup", onClick: go }
          : restore
            ? { label: "Restore", primary: true, data: "data-dz-run-restore", onClick: go }
            : { label: "Reset", primary: true, data: "data-dz-run-reset", onClick: go },
        { label: "Hủy", onClick: cancel, data: "data-dz-cancel" },
      ],
    });
  }

  /*
   * Backup và Restore chỉ chạy khi không còn bản nháp nào trên trang. Chỉ Worker kiểm tra, một lớp:
   * Worker trả 409 drafts_exist thì báo Xuất bản trước, không chạy. (Chỉnh bởi Grok Bot (Coder) — 16/12/2026, một lớp kiểm tra)
   */
  function draftsBlocked(mode) {
    const name = modeName(mode);
    promptBusy({
      title: name + " chưa chạy",
      text: "Còn bản nháp chưa xuất bản. Hãy Xuất bản trước rồi " + name + " lại.",
      buttons: [{ label: "Đóng", onClick: cancel, data: "data-dz-close" }],
    });
  }

  async function run(mode, ids, resume) {
    const a = admin();
    const backup = mode === "backup";
    const restore = mode === "restore";
    const steps = [backup ? "Sao lưu các mục đã chọn" : restore ? "Ghi đè bản Khách bằng bản sao lưu" : "Xóa sạch Nháp và Khách, đặt lại bộ đếm"];
    if (a && a.beginBusySteps) await a.beginBusySteps(steps, "Đang " + modeName(mode), { bullets: true });
    let res;
    try {
      res = resume
        ? await api("/admin/reset/step", "POST", {})
        : backup
          ? await api("/admin/backup", "POST", { sections: ids, confirm: "BACKUP" })
          : restore
            ? await api("/admin/restore", "POST", { sections: ids, confirm: "RESTORE" })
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
    if ((backup || restore) && res.status === 409 && res.data && res.data.error === "drafts_exist") {
      draftsBlocked(mode);
      return;
    }
    const ok = Boolean(res.ok && res.data.done && !res.data.failed);
    if (!ok && !restoreDone && a && a.markBusyStepError) a.markBusyStepError();
    /* Restore xong mà có mục bị từ chối vì thiếu bản sao lưu: vẫn là Restore xong, dòng kết quả ghi rõ mục đó. */
    const restoreDone = Boolean(restore && res.ok && res.data.done);
    const title = restore ? (restoreDone ? "Restore xong" : "Restore chưa xong") : modeName(mode) + (ok ? " xong" : " chưa xong");
    const reload = Boolean((!backup && ok) || restoreDone);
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
    bindActivate(link, handler, { preventDefault: true });
  }
  window.addEventListener("mint-admin-change", applyMenu);
  window.MintReset = { open, applyMenu, setSubmenu };
  applyMenu();
})();
