/** Admin: Quản lý bài viết (CF essays — thêm / sửa / xóa). */
(function () {
  const TXT = /\.txt$/i;
  const IMG = /\.(jpe?g|png|gif|webp)$/i;
  const IMAGE_ACCEPT = /\.(jpe?g|png|gif|webp)$/i;
  const IMAGE_MIME = /^(image\/jpeg|image\/png|image\/gif|image\/webp)$/i;
  /** Cạnh dài tối đa ảnh bài. Ảnh tĩnh → WebP. GIF động trong trần thì giữ nguyên. */
  const ESSAY_MAX_EDGE = 900;
  const ESSAY_WEBP_QUALITY = 0.82;
  const VID = /\.mp4$/i;

  let indexData = { nextId: 1, ids: [] };
  let catalog = [];
  let essaySelected = new Set();
  let editingId = null;
  let editIsNew = false;
  /* Bài mới chưa có số: số bài lấy từ bộ đếm chung counters/essay.json lúc Lưu lần đầu vào Nháp,
     không dùng nextId nữa. Giữ số rồi mà Lưu lỗi → lần Lưu sau dùng lại đúng số đó. (Chỉnh bởi Grok Bot (Coder) — 15/12/2026) */
  const NEW_ESSAY_ID = "new";
  /* Bài ẩn: { ids, published } từ GET /api/essays/hidden, chỉ admin. */
  let hiddenInfo = null;
  let editDraft = null;
  /** Snapshot lúc mở form edit — dirty confirm (Phần D). */
  let editBaseline = "";
  const ESSAY_WINDOW_ID = "admin-essay";

  function isBusy() {
    return document.documentElement.classList.contains("is-admin-busy");
  }

  function cfg() {
    return window.MINT_ADMIN_CONFIG || window.MINT_DATA_CONFIG || {};
  }

  function apiBase() {
    return String(
      cfg().dataApiBase || "https://mint-yoga-coffee.linh-hvd.workers.dev/api"
    ).replace(/\/$/, "");
  }

  function session() {
    return window.MintAdmin && window.MintAdmin.getSession ? window.MintAdmin.getSession() : null;
  }

  async function adminApi(path, { method = "GET", token, body, rawText, contentType } = {}) {
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    let payload;
    if (body != null) {
      if (rawText) {
        payload = String(body);
        headers["Content-Type"] = contentType || "text/plain; charset=utf-8";
      } else {
        payload = JSON.stringify(body);
        headers["Content-Type"] = "application/json";
      }
    }
    const res = await fetch(`${apiBase()}${path.startsWith("/") ? path : `/${path}`}`, {
      method,
      headers,
      body: payload,
    });
    if (!res.ok) {
      const t = await res.text().catch(() => "");
      throw new Error(t || String(res.status));
    }
    if (res.status === 204) return null;
    const ct = res.headers.get("Content-Type") || "";
    if (ct.includes("application/json")) return res.json();
    return res.text();
  }

  function utf8ToBase64(text) {
    return btoa(unescape(encodeURIComponent(String(text ?? ""))));
  }

  /*
   * Khối mới mang tên tạm "__moi-<n>.<đuôi>" tới lúc Lưu; Lưu mới xin số bộ đếm chung (Worker)
   * rồi đổi thành text_0000017.txt / pic_0000042.webp. Bỏ uniquePartName cũ (chỉ xét parts hiện tại
   * nên tên vừa xoá có thể bị dùng lại). (Chỉnh bởi Grok Bot (Coder) — 14/12/2026)
   */
  let tempSeq = 0;

  function pure() {
    return window.MintAdminPure || {};
  }

  function newTempPartName(ext) {
    tempSeq += 1;
    return pure().tempPartName(tempSeq, ext);
  }

  /**
   * Xin số bộ đếm cho các tên tạm rồi đổi tên trong editDraft + DOM form.
   * Không xin được số (Worker chưa có endpoint, lỗi mạng, bộ đếm hỏng) → ném lỗi, KHÔNG ghi file nào.
   */
  async function assignRealPartNames() {
    const P = pure();
    const counts = P.tempPartCounts(editDraft.parts);
    if (!counts["essay-text"] && !counts["essay-image"]) return;
    const reserve = window.MintAdmin && window.MintAdmin.reserveCounter;
    if (!reserve) throw new Error("Chưa xin được số thứ tự file từ máy chủ. Chưa lưu gì — thử lại sau.");
    const stems = {};
    for (const kind of ["essay-text", "essay-image"]) {
      if (!counts[kind]) continue;
      const got = await reserve(kind, counts[kind]);
      stems[kind] = got.stems;
    }
    const map = P.counterNameMap(editDraft.parts, stems);
    Object.assign(editDraft, P.applyPartRenames(editDraft, map));
    const form = document.querySelector(".articles-admin-form");
    if (form) {
      form.querySelectorAll("[data-part-name]").forEach((el) => {
        const next = map[el.dataset.partName];
        if (next) el.dataset.partName = next;
      });
    }
  }

  /** Bài mới: xin số bài ở bộ đếm chung (3 chữ số). Đã có số thì thôi. Không xin được → ném lỗi, không ghi gì. */
  async function assignRealEssayId() {
    if (!editIsNew || editingId !== NEW_ESSAY_ID) return;
    const reserve = window.MintAdmin && window.MintAdmin.reserveCounter;
    if (!reserve) throw new Error("Chưa xin được số bài từ máy chủ. Chưa lưu gì — thử lại sau.");
    const got = await reserve("essay", 1);
    const id = String(got.stems[0] || "");
    if (!/^\d{3,}$/.test(id)) throw new Error("Chưa xin được số bài từ máy chủ. Chưa lưu gì — thử lại sau.");
    editingId = id;
  }

  function syncEditDraftFromForm() {
    const form = document.querySelector(".articles-admin-form");
    if (!form || !editDraft) return;
    const titleEl = form.querySelector('[data-essay-field="title"]');
    const dateEl = form.querySelector('[data-essay-field="date"]');
    if (titleEl) editDraft.title = titleEl.value;
    if (dateEl) editDraft.date = dateEl.value;
    if (!editDraft.texts) editDraft.texts = {};
    form.querySelectorAll("textarea[data-part-name]").forEach((ta) => {
      editDraft.texts[ta.dataset.partName] = ta.value;
    });
  }

  function scrollToEssayPart(name) {
    if (!name) return;
    const body = document.querySelector("[data-articles-admin-body]");
    const row = body && body.querySelector(`.articles-admin-part[data-part-name="${CSS.escape(name)}"]`);
    if (!row) return;
    const go = () => {
      row.scrollIntoView({ block: "nearest", behavior: "smooth" });
      const ta = row.querySelector("textarea[data-part-name]");
      if (ta) {
        try {
          ta.focus({ preventScroll: true });
        } catch (error) {
          ta.focus();
        }
      }
    };
    window.requestAnimationFrame(() => window.requestAnimationFrame(go));
  }

  function appendPart(name, { text = "", imageBytes = null, contentType = "" } = {}) {
    syncEditDraftFromForm();
    editDraft.parts.push(name);
    if (TXT.test(name)) {
      if (!editDraft.texts) editDraft.texts = {};
      editDraft.texts[name] = text;
    }
    if (imageBytes && IMG.test(name)) {
      if (!editDraft.pendingImages) editDraft.pendingImages = {};
      const type = contentType || "application/octet-stream";
      editDraft.pendingImages[name] = {
        bytes: imageBytes,
        contentType: type,
        previewUrl: URL.createObjectURL(new Blob([imageBytes], { type })),
      };
    }
    renderEdit({ scrollToPart: name });
  }

  function essayEditSnapshot() {
    if (!editDraft || editingId === null) return "";
    syncEditDraftFromForm();
    return JSON.stringify({
      title: String(editDraft.title || ""),
      date: String(editDraft.date || ""),
      parts: editDraft.parts || [],
      texts: editDraft.texts || {},
      pending: Object.keys(editDraft.pendingImages || {}).sort(),
    });
  }

  function essayIsDirty() {
    if (editingId === null || !editDraft) return false;
    return essayEditSnapshot() !== editBaseline;
  }

  function markEssayBaseline() {
    editBaseline = essayEditSnapshot();
  }

  function appendTextBlock() {
    const name = newTempPartName(".txt");
    appendPart(name, { text: "" });
  }

  function isEssayImageFile(file) {
    if (!file) return false;
    if (IMAGE_ACCEPT.test(file.name || "")) return true;
    if (IMAGE_MIME.test(file.type || "")) return true;
    return false;
  }

  async function onEssayImageInputChange(event) {
    const input = (event && event.target) || document.querySelector("[data-articles-admin-image-file]");
    const file = input && input.files && input.files[0];
    if (input) input.value = "";
    if (!file) return;
    if (!editingId || !editDraft) {
      window.alert("Mở form Thêm bài / Sửa bài trước khi chèn ảnh.");
      return;
    }
    if (
      /\.hei[cf]/i.test(file.name || "") ||
      /image\/hei[cf]/i.test(file.type || "") ||
      !isEssayImageFile(file)
    ) {
      window.alert("Ảnh sai định dạng.");
      return;
    }
    try {
      const encode = window.MintAdmin && window.MintAdmin.runImageEncode;
      const prepare = () => {
        if (!window.MintImageEncode || typeof window.MintImageEncode.prepareRaster !== "function") {
          throw new Error("Không xử lý được ảnh.");
        }
        return window.MintImageEncode.prepareRaster(file, ESSAY_MAX_EDGE, {
          keepAnimatedGif: true,
          quality: ESSAY_WEBP_QUALITY,
        });
      };
      const encoded = encode ? await encode(prepare) : await prepare();
      if (!editDraft || !editingId) return;
      const name = newTempPartName(encoded.ext || ".webp");
      appendPart(name, {
        imageBytes: encoded.bytes,
        contentType: encoded.type,
      });
    } catch (error) {
      window.alert(error.message || "Không xử lý được ảnh.");
    }
  }

  function pickAndAppendImage() {
    if (isBusy() || !editDraft || editingId === null) return;
    const overlay = document.querySelector("[data-articles-admin-overlay]");
    const input = overlay ? ensureEssayImageInput(overlay) : null;
    if (!input) {
      window.alert("Không mở được chọn ảnh — F5 rồi thử lại.");
      return;
    }
    input.value = "";
    input.click();
  }

  function movePart(index, delta) {
    syncEditDraftFromForm();
    const j = index + delta;
    if (j < 0 || j >= editDraft.parts.length) return;
    const [moved] = editDraft.parts.splice(index, 1);
    editDraft.parts.splice(j, 0, moved);
    renderEdit({ scrollToPart: moved });
  }

  function assetKind(name) {
    if (TXT.test(name)) return "txt";
    if (IMG.test(name)) return "img";
    if (VID.test(name)) return "video";
    return "other";
  }

  function mediaUrl(id, name) {
    if (window.MintDataApi && typeof window.MintDataApi.mediaEssayUrl === "function") {
      const url = window.MintDataApi.mediaEssayUrl(id, name);
      if (url) return url;
    }
    return `${apiBase()}/media/essay/${encodeURIComponent(id)}/${encodeURIComponent(name)}`;
  }

  function cacheBust(url) {
    const join = String(url || "").includes("?") ? "&" : "?";
    return `${url}${join}t=${Date.now()}`;
  }

  function draftReadHeaders() {
    const s = session();
    if (!s || !s.accessToken) return {};
    return { Authorization: `Bearer ${s.accessToken}` };
  }

  /** YYYYMMDD từ d/m/y; 0 nếu sai. */
  function essayDateValue(text) {
    const m = String(text || "")
      .trim()
      .match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (!m) return 0;
    const day = Number(m[1]);
    const month = Number(m[2]);
    const year = Number(m[3]);
    const dt = new Date(year, month - 1, day);
    if (dt.getFullYear() !== year || dt.getMonth() !== month - 1 || dt.getDate() !== day) {
      return 0;
    }
    return year * 10000 + month * 100 + day;
  }

  /** List admin: mới→cũ theo ngày đăng; cùng ngày → id lớn trước. */
  function sortCatalogByPostedNewestFirst() {
    catalog.sort((a, b) => {
      const diff = essayDateValue(b && b.date) - essayDateValue(a && a.date);
      if (diff) return diff;
      return String((b && b.id) || "").localeCompare(String((a && a.id) || ""), "en", {
        numeric: true,
      });
    });
  }

  async function loadCatalog() {
    if (!window.MintDataApi) throw new Error("Thiếu MintDataApi.");
    const raw = await window.MintDataApi.essaysIndex();
    /* Chưa có index (kho trống, 404 → "") hoặc rỗng = chưa có bài nào, không phải lỗi.
       null = lỗi mạng / máy chủ → mới báo lỗi. */
    if (raw == null) throw new Error("Không tải được danh sách bài viết.");
    indexData = String(raw).trim() ? JSON.parse(raw) : { nextId: 1, ids: [] };
    if (!indexData || typeof indexData !== "object" || Array.isArray(indexData)) {
      indexData = { nextId: 1, ids: [] };
    }
    const ids = Array.isArray(indexData.ids) ? indexData.ids : [];
    indexData.ids = [...ids];
    /* Số bài kế tiếp: giữ nextId đã lưu; thiếu thì lớn nhất trong ids + 1 (không trùng). */
    const maxId = ids.reduce((m, id) => Math.max(m, parseInt(id, 10) || 0), 0);
    const storedNext = Number(indexData.nextId);
    indexData.nextId = Math.max(Number.isFinite(storedNext) ? Math.floor(storedNext) : 1, maxId + 1, 1);
    catalog = [];
    for (const id of ids) {
      const padded = String(id).padStart(3, "0");
      const metaRaw = await window.MintDataApi.essayMeta(id);
      if (!metaRaw) {
        catalog.push({
          id: padded,
          title: "not found",
          date: "",
          parts: [],
          missing: true,
        });
        continue;
      }
      const meta = JSON.parse(metaRaw);
      catalog.push({
        id: padded,
        title: String(meta.title || "").trim(),
        date: String(meta.date || "").trim(),
        parts: Array.isArray(meta.parts) ? [...meta.parts] : [],
      });
    }
    sortCatalogByPostedNewestFirst();
    hiddenInfo =
      window.MintAdmin && window.MintAdmin.essayHiddenInfo ? await window.MintAdmin.essayHiddenInfo() : null;
  }

  function ensureEssayImageInput(overlay) {
    if (!overlay) return null;
    let input = overlay.querySelector("[data-articles-admin-image-file]");
    if (!input) {
      input = document.createElement("input");
      input.type = "file";
      input.accept = "image/*";
      input.tabIndex = -1;
      input.setAttribute("aria-hidden", "true");
      input.setAttribute("data-articles-admin-image-file", "");
      /* Không dùng attribute hidden / parent ẩn — iOS hay bỏ change. */
      input.style.cssText =
        "position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;pointer-events:none";
      overlay.append(input);
    }
    /* Input có sẵn trong HTML trước đây return sớm → không gắn change (Thêm ảnh im lặng). */
    if (input.dataset.boundChange !== "1") {
      input.dataset.boundChange = "1";
      input.addEventListener("change", onEssayImageInputChange);
    }
    return input;
  }

  function ensureOverlay() {
    let overlay = document.querySelector("[data-articles-admin-overlay]");
    if (overlay) {
      ensureEssayImageInput(overlay);
      return overlay;
    }
    overlay = document.createElement("div");
    overlay.className = "admin-overlay articles-admin-overlay";
    overlay.hidden = true;
    overlay.setAttribute("data-articles-admin-overlay", "1");
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-label", "Quản lý bài viết");
    overlay.innerHTML = `
      <button type="button" class="photo-overlay__close" aria-label="Đóng quản lý bài viết" data-articles-admin-close></button>
      <div class="admin-overlay__chrome">
        <div class="admin-overlay__titles">
          <h2 class="admin-overlay__title" data-articles-admin-title>Quản lý bài viết</h2>
          <p class="admin-overlay__who" data-articles-admin-overlay-who></p>
        </div>
      </div>
      <div class="admin-overlay__body" data-articles-admin-body></div>
      <div class="admin-overlay__foot" data-articles-admin-foot-list>
        <button type="button" class="admin__btn admin__btn--primary" data-articles-admin-add>Thêm bài</button>
        <button type="button" class="admin__btn admin__btn--clay is-empty" data-articles-admin-edit-selected disabled>Sửa</button>
        <button type="button" class="admin__btn admin__btn--danger is-empty" data-articles-admin-delete disabled>Xóa (0)</button>
      </div>
      <div class="admin-overlay__foot" data-articles-admin-foot-form hidden>
        <button type="button" class="admin__btn admin__btn--primary" data-articles-admin-add-text>+ Text</button>
        <button type="button" class="admin__btn admin__btn--primary" data-articles-admin-add-img>+ Ảnh</button>
        <button type="button" class="admin__btn admin__btn--primary" data-articles-admin-save>Lưu</button>
      </div>
      <input type="file" data-articles-admin-image-file accept="image/*" tabindex="-1" aria-hidden="true" style="position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;pointer-events:none">
    `;
    document.documentElement.append(overlay);
    if (window.MintPageScrollLock) window.MintPageScrollLock.bindTouchShield(overlay);
    ensureEssayImageInput(overlay);
    bindActivate(overlay.querySelector("[data-articles-admin-close]"), requestEssayWindowClose, {
      suppressClickThrough: true,
    });
    bindActivate(overlay.querySelector("[data-articles-admin-add]"), addEssayItem);
    bindActivate(overlay.querySelector("[data-articles-admin-edit-selected]"), editSelectedEssay);
    bindActivate(overlay.querySelector("[data-articles-admin-delete]"), deleteSelectedEssays);
    bindActivate(overlay.querySelector("[data-articles-admin-add-text]"), appendTextBlock);
    bindActivate(overlay.querySelector("[data-articles-admin-add-img]"), pickAndAppendImage);
    bindActivate(overlay.querySelector("[data-articles-admin-save]"), saveEdit);
    return overlay;
  }

  function exitEssayEditToList() {
    editingId = null;
    editIsNew = false;
    editDraft = null;
    editBaseline = "";
    renderList();
    focusEssayClose();
  }

  function essayEditInOverlayOpts() {
    const api = window.MintAdminEditInOverlay;
    const msg = api ? api.DEFAULT_DISCARD_MSG : "";
    return {
      isEditing: () => editingId !== null,
      isDirty: essayIsDirty,
      onBackToList: exitEssayEditToList,
      confirmMessage: msg,
    };
  }

  function setEssayOverlayTitle(text) {
    const title = document.querySelector(
      "[data-articles-admin-overlay] .admin-overlay__title"
    );
    if (title) title.textContent = text;
  }

  function updateEssayListActions() {
    const editing = editingId !== null;
    const n = essaySelected.size;
    const deleteBtn = document.querySelector("[data-articles-admin-delete]");
    if (deleteBtn) {
      const empty = n === 0;
      deleteBtn.hidden = editing;
      deleteBtn.textContent = `Xóa (${n})`;
      deleteBtn.disabled = isBusy() || empty;
      deleteBtn.classList.toggle("is-empty", empty);
    }
    const editSelectedBtn = document.querySelector("[data-articles-admin-edit-selected]");
    if (editSelectedBtn) {
      const one = n === 1;
      const only = one ? catalog.find((item) => item.id === [...essaySelected][0]) : null;
      editSelectedBtn.hidden = editing;
      editSelectedBtn.disabled = isBusy() || !one || Boolean(only && only.missing);
      editSelectedBtn.classList.toggle("is-empty", !one);
    }
    const addBtn = document.querySelector("[data-articles-admin-add]");
    if (addBtn) {
      addBtn.hidden = editing;
      addBtn.disabled = isBusy();
    }
    const busy = isBusy();
    ["[data-articles-admin-add-text]", "[data-articles-admin-add-img]", "[data-articles-admin-save]"].forEach(
      (sel) => {
        const el = document.querySelector(sel);
        if (el) el.disabled = busy;
      }
    );
  }

  function essayFootMode() {
    const listFoot = document.querySelector("[data-articles-admin-foot-list]");
    const formFoot = document.querySelector("[data-articles-admin-foot-form]");
    const editing = editingId !== null;
    if (listFoot) listFoot.hidden = editing;
    if (formFoot) formFoot.hidden = !editing;
    updateEssayListActions();
  }

  function renderList() {
    essayFootMode();
    setEssayOverlayTitle("Quản lý bài viết");
    const body = document.querySelector("[data-articles-admin-body]");
    if (!body) return;
    body.replaceChildren();
    if (!catalog.length) {
      const p = document.createElement("p");
      p.className = "admin-overlay__muted";
      p.textContent = "Chưa có bài viết.";
      body.append(p);
      essayFootMode();
      focusEssayClose();
      return;
    }
    const list = document.createElement("div");
    list.className = "notices-admin-list";
    catalog.forEach((item) => {
      const row = document.createElement("label");
      row.className = "notices-admin-row";
      row.setAttribute("data-articles-admin-row", item.id);
      const check = document.createElement("input");
      check.type = "checkbox";
      check.checked = essaySelected.has(item.id);
      check.disabled = isBusy();
      check.setAttribute("aria-label", `Chọn ${item.title}`);
      check.addEventListener("change", () => {
        if (check.checked) essaySelected.add(item.id);
        else essaySelected.delete(item.id);
        row.classList.toggle("is-selected", check.checked);
        updateEssayListActions();
      });
      const main = document.createElement("span");
      main.className = "notices-admin-row__main";
      const title = document.createElement("span");
      title.className = "notices-admin-row__title";
      title.textContent = item.title;
      const dates = document.createElement("span");
      dates.className = "notices-admin-row__meta";
      dates.textContent = item.missing ? item.id : item.date || "—";
      const kind = document.createElement("span");
      kind.className = "notices-admin-row__kind";
      const nParts = Array.isArray(item.parts) ? item.parts.length : 0;
      kind.textContent = item.missing ? "not found" : nParts ? `${nParts} khối` : "Không khối";
      main.append(title, dates, kind);
      row.classList.toggle("is-selected", check.checked);
      row.append(check, main);
      /* Mắt chỉ để xem: mở = khách thấy, gạch = đang ẩn, khoá = bài chưa xuất bản. Đổi ẩn/hiện ở thẻ bài ngoài trang. */
      const P = window.MintAdminPure;
      if (P && P.essayEyeState && !item.missing) {
        const eye = P.essayEyeState(item.id, hiddenInfo);
        const icon = document.createElement("span");
        icon.className = "notices-admin-row__eye is-" + eye.state;
        icon.setAttribute("role", "img");
        icon.setAttribute("aria-label", eye.listLabel);
        icon.title = eye.listLabel;
        icon.innerHTML = P.essayEyeSvg(eye.hidden);
        row.append(icon);
        row.classList.toggle("is-hidden-essay", eye.hidden);
      }
      list.append(row);
    });
    body.append(list);
    essayFootMode();
    focusEssayClose();
  }

  function editSelectedEssay() {
    if (isBusy() || essaySelected.size !== 1) return;
    const id = [...essaySelected][0];
    openEdit(id);
  }

  function addEssayItem() {
    if (isBusy()) return;
    essaySelected = new Set();
    editingId = NEW_ESSAY_ID;
    editIsNew = true;
    const partName = newTempPartName(".txt");
    editDraft = {
      title: "",
      date: window.MintAdmin && window.MintAdmin.todayDmY ? window.MintAdmin.todayDmY() : "",
      parts: [partName],
      baselineParts: [],
      texts: { [partName]: "Nội dung bài viết mới" },
      loadedTexts: {},
      pendingImages: {},
    };
    renderEdit();
    markEssayBaseline();
    focusEssayClose();
  }

  function focusEssayClose() {
    if (window.MintWindowStack) {
      window.MintWindowStack.focusTop();
      return;
    }
    const closeBtn = document.querySelector("[data-articles-admin-close]");
    if (closeBtn) closeBtn.focus();
  }

  function cancelEdit() {
    const api = window.MintAdminEditInOverlay;
    if (api) {
      api.leaveAdminSubform({ ...essayEditInOverlayOpts(), skipConfirm: true });
      return;
    }
    exitEssayEditToList();
  }

  async function openEdit(id) {
    if (isBusy()) return;
    if (window.MintDataApi && window.MintDataApi.ensureDraftTicket) {
      await window.MintDataApi.ensureDraftTicket().catch(() => {});
    }
    const item = catalog.find((e) => e.id === id);
    if (!item || item.missing) return;
    editIsNew = false;
    editingId = id;
    essaySelected = new Set();
    const texts = {};
    for (const name of item.parts) {
      if (!TXT.test(name)) continue;
      try {
        const res = await fetch(cacheBust(mediaUrl(id, name)), {
          cache: "no-store",
          headers: draftReadHeaders(),
        });
        /* File kết thúc bằng "\n" do Lưu thêm; bỏ đúng một cái để Lưu lại không dài thêm (lỗi 4). */
        const raw = res.ok ? await res.text() : "";
        texts[name] =
          window.MintAdminPure && window.MintAdminPure.stripOneTrailingNewline
            ? window.MintAdminPure.stripOneTrailingNewline(raw)
            : raw.replace(/\r?\n$/, "");
      } catch (error) {
        texts[name] = "";
      }
    }
    editDraft = {
      title: item.title,
      date: item.date,
      parts: [...item.parts],
      baselineParts: [...item.parts],
      texts,
      /* Nội dung lúc nạp: Lưu chỉ ghi khối khác bản này (khối không đổi giữ file cũ, không có bản nháp). */
      loadedTexts: { ...texts },
      pendingImages: {},
    };
    renderEdit();
    markEssayBaseline();
    focusEssayClose();
  }

  function renderEdit(opts) {
    syncEditDraftFromForm();
    essayFootMode();
    setEssayOverlayTitle(editIsNew ? "Thêm bài viết" : "Sửa bài viết");
    const body = document.querySelector("[data-articles-admin-body]");
    if (!body || !editDraft) return;
    body.replaceChildren();
    const form = document.createElement("form");
    form.className = "notices-admin-form articles-admin-form";
    form.innerHTML = `
      <label class="notices-admin-form__field">
        <span>Tiêu đề</span>
        <input type="text" data-essay-field="title" value="" autocomplete="off" data-title-max="90">
        <span class="notices-admin-form__title-remain" data-title-remain aria-live="polite"></span>
      </label>
      <label class="notices-admin-form__field">
        <span>Ngày đăng (d/m/y)</span>
        <input type="text" data-essay-field="date" value="">
      </label>
    `;
    const titleInput = form.querySelector('[data-essay-field="title"]');
    titleInput.value = editDraft.title;
    form.querySelector('[data-essay-field="date"]').value = editDraft.date;
    if (typeof window.MintBindTitleRemain === "function") {
      window.MintBindTitleRemain(titleInput, form.querySelector("[data-title-remain]"), 90);
    }
    const grid = document.createElement("div");
    grid.className = "articles-admin-parts";
    grid.setAttribute("data-essay-parts", "1");
    editDraft.parts.forEach((name, index) => {
      grid.append(buildPartRow(name, index));
    });
    form.append(grid);
    if (typeof window.MintBindAdminPlainText === "function") {
      window.MintBindAdminPlainText(form);
    }
    body.append(form);
    if (opts && opts.scrollToPart) scrollToEssayPart(opts.scrollToPart);
  }

  function partIconBtn(className, ariaLabel) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = className;
    btn.setAttribute("aria-label", ariaLabel);
    return btn;
  }

  function buildPartRow(name, index) {
    const n = editDraft.parts.length;
    const row = document.createElement("div");
    row.className = "articles-admin-part";
    row.dataset.index = String(index);
    row.dataset.partName = name;
    const body = document.createElement("div");
    body.className = "articles-admin-part__body";
    const kind = assetKind(name);
    if (kind === "txt") {
      const ta = document.createElement("textarea");
      ta.rows = 6;
      ta.value = editDraft.texts[name] || "";
      ta.dataset.partName = name;
      body.append(ta);
    } else if (kind === "img") {
      const img = document.createElement("img");
      const pend = editDraft.pendingImages && editDraft.pendingImages[name];
      img.src = pend ? pend.previewUrl : cacheBust(mediaUrl(editingId, name));
      img.alt = "";
      img.loading = "lazy";
      body.append(img);
    } else if (kind === "video") {
      const p = document.createElement("p");
      p.className = "admin-overlay__muted";
      p.textContent = "Video (chỉ xem)";
      body.append(p);
    } else {
      body.textContent = name;
    }
    const actions = document.createElement("div");
    actions.className = "articles-admin-part__actions";
    const up = partIconBtn(
      "articles-admin-part__icon-btn articles-admin-part__icon-btn--up",
      "Chuyển khối lên"
    );
    up.disabled = index === 0;
    bindActivate(up, () => movePart(index, -1));
    const down = partIconBtn(
      "articles-admin-part__icon-btn articles-admin-part__icon-btn--down",
      "Chuyển khối xuống"
    );
    down.disabled = index >= n - 1;
    bindActivate(down, () => movePart(index, 1));
    const del = partIconBtn(
      "articles-admin-part__icon-btn articles-admin-part__icon-btn--delete",
      "Xóa khối"
    );
    bindActivate(del, () => {
      if (!window.confirm("Xóa khối này khỏi bài? (Áp dụng khi Lưu.)")) return;
      syncEditDraftFromForm();
      editDraft.parts.splice(index, 1);
      delete editDraft.texts[name];
      if (editDraft.pendingImages) delete editDraft.pendingImages[name];
      /* Cuộn tới khối dưới (cùng index sau khi xóa); hết thì khối trên (cuối). */
      const focusName =
        editDraft.parts[index] || editDraft.parts[editDraft.parts.length - 1] || null;
      renderEdit(focusName ? { scrollToPart: focusName } : undefined);
    });
    actions.append(up, down, del);
    row.append(actions, body);
    return row;
  }

  function onEssayOverlayClose() {
    const api = window.MintAdminEditInOverlay;
    if (!api) {
      closeOverlay();
      return;
    }
    return api.onAdminManageOverlayClose({
      ...essayEditInOverlayOpts(),
      isBusy: isBusy,
      closeManage: closeOverlay,
    });
  }

  function requestEssayWindowClose() {
    if (window.MintWindowStack) {
      window.MintWindowStack.requestClose(ESSAY_WINDOW_ID);
      return;
    }
    const api = window.MintAdminEditInOverlay;
    const msg = api ? api.DEFAULT_DISCARD_MSG : "Có thay đổi chưa lưu. Đóng và bỏ các thay đổi?";
    if (api) {
      if (editingId !== null) {
        if (
          api.leaveAdminSubform({ ...essayEditInOverlayOpts(), skipConfirm: false }) ===
          "stay"
        ) {
          return;
        }
        return;
      }
    }
    if (editingId !== null) {
      exitEssayEditToList();
      return;
    }
    if (essayIsDirty() && !window.confirm(msg)) return;
    closeOverlay();
  }

  function registerEssayWindow() {
    const push = window.MintAdmin && window.MintAdmin.pushAdminWindow;
    const msg = window.MintAdminEditInOverlay
      ? window.MintAdminEditInOverlay.DEFAULT_DISCARD_MSG
      : "Có thay đổi chưa lưu. Đóng và bỏ các thay đổi?";
    if (push) {
      push(ESSAY_WINDOW_ID, "[data-articles-admin-overlay]", "[data-articles-admin-close]", {
        isDirty: essayIsDirty,
        confirmMessage: msg,
        onClose: () => onEssayOverlayClose(),
      });
      return;
    }
    if (!window.MintWindowStack) return;
    window.MintWindowStack.push({
      id: ESSAY_WINDOW_ID,
      getElement: () => document.querySelector("[data-articles-admin-overlay]"),
      getCloseButton: () => document.querySelector("[data-articles-admin-close]"),
      isDirty: essayIsDirty,
      confirmMessage: msg,
      onClose: () => onEssayOverlayClose(),
    });
  }

  /** Ngày d/m/y hợp lệ (lịch thật); trả chuỗi chuẩn `d/m/yyyy`. */
  function parseEssayDmY(text) {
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

  async function saveEdit() {
    if (isBusy()) return;
    const s = session();
    if (!s || !s.accessToken || !editDraft || !editingId) return;
    const form = document.querySelector(".articles-admin-form");
    if (!form || !window.MintAdmin || !window.MintAdmin.beginBusyCheck) return;
    const titleEl = form.querySelector('[data-essay-field="title"]');
    const titleRaw = String(titleEl && titleEl.value ? titleEl.value : "");
    const title = titleRaw.trim();
    const dateEl = form.querySelector('[data-essay-field="date"]');
    const dateRaw = String(dateEl && dateEl.value ? dateEl.value : "").trim();
    const date = parseEssayDmY(dateRaw);
    const errors = [];
    let focusEl = null;
    if (!title) {
      errors.push("Thiếu tiêu đề");
      focusEl = titleEl;
    } else if (titleRaw.length > 90) {
      errors.push("Tiêu đề tối đa 90 ký tự.");
      focusEl = titleEl;
    }
    if (!date) {
      errors.push("Ngày không hợp lệ.");
      if (!focusEl) focusEl = dateEl;
    }
    if (errors.length) {
      window.alert(errors.join("\n"));
      if (focusEl) focusEl.focus();
      return;
    }
    await window.MintAdmin.beginBusyCheck(window.MintAdmin.busyCommitSteps);
    form.querySelectorAll("textarea[data-part-name]").forEach((ta) => {
      editDraft.texts[ta.dataset.partName] = ta.value;
    });
    try {
      await assignRealEssayId();
      await assignRealPartNames();
    } catch (error) {
      if (window.MintAdmin && window.MintAdmin.showCounterProblem && window.MintAdmin.showCounterProblem(error)) return;
      if (window.MintAdmin && window.MintAdmin.failBusyCheck) window.MintAdmin.failBusyCheck();
      window.alert(error.message || "Không xin được số file.");
      return;
    }
    const meta = { title, date, parts: editDraft.parts };
    const plan = window.MintAdminPure.essaySavePlan(editDraft);
    const removed = plan.removed;
    const writeNames = new Set([...plan.writeTexts, ...plan.writeImages]);
    const removeId = editingId;
    /* Xóa khối cũ sau khi meta mới đã lưu — lưu lỗi thì bài cũ vẫn đủ ảnh. */
    const deleteRemoved = async () => {
      for (const name of removed) {
        try {
          await adminApi(
            `/media/essay/${encodeURIComponent(removeId)}/${encodeURIComponent(name)}`,
            { method: "DELETE", token: s.accessToken }
          );
        } catch (error) {
          /* 404 = đã mất trên R2 */
        }
      }
    };
    const files = [
      {
        path: `essays/${editingId}/_meta.json`,
        contentBase64: utf8ToBase64(`${JSON.stringify(meta, null, 2)}\n`),
      },
    ];
    editDraft.parts.forEach((name) => {
      if (!writeNames.has(name)) return;
      if (TXT.test(name)) {
        files.push({
          path: `essays/${editingId}/${name}`,
          contentBase64: utf8ToBase64(
            `${
              typeof window.MintPlainMultiline === "function"
                ? window.MintPlainMultiline(editDraft.texts[name])
                : editDraft.texts[name] || ""
            }\n`
          ),
        });
        return;
      }
      const pend = editDraft.pendingImages && editDraft.pendingImages[name];
      if (pend && IMG.test(name)) {
        files.push({
          path: `essays/${editingId}/${name}`,
          bytes: pend.bytes,
          contentType: pend.contentType,
        });
      }
    });
    if (editIsNew) {
      const id = editingId;
      const idNum = parseInt(id, 10);
      const padded = String(id).padStart(3, "0");
      if (!indexData.ids.some((x) => String(x).padStart(3, "0") === padded)) {
        indexData.ids = [padded, ...indexData.ids.map((x) => String(x).padStart(3, "0"))];
      }
      if (Number.isFinite(idNum)) {
        indexData.nextId = Math.max(Number(indexData.nextId) || 1, idNum + 1);
      }
      files.unshift({
        path: "essays/_index.json",
        contentBase64: utf8ToBase64(`${JSON.stringify(indexData, null, 2)}\n`),
      });
    }
    const wasNew = editIsNew;
    try {
      const ok = await window.MintAdmin.persistEssayFiles(
        s.accessToken,
        files,
        wasNew ? `Admin: thêm bài ${editingId}` : `Admin: sửa bài ${editingId}`,
        removed.length ? deleteRemoved : null
      );
      if (!ok) return;
      editingId = null;
      editIsNew = false;
      editDraft = null;
    } catch (error) {
      if (window.MintAdmin && window.MintAdmin.failBusyCheck) window.MintAdmin.failBusyCheck();
      window.alert(error.message || "Không lưu được.");
    }
  }

  async function deleteSelectedEssays() {
    const s = session();
    if (!s || !s.accessToken || isBusy()) return;
    if (!essaySelected.size) return;
    const ids = [...essaySelected].map((id) => String(id).padStart(3, "0"));
    const n = ids.length;
    if (!window.confirm(`Xóa ${n} bài đã chọn? Không hoàn tác.`)) return;
    if (!window.MintAdmin || !window.MintAdmin.beginBusyCheck) return;
    await window.MintAdmin.beginBusyCheck(window.MintAdmin.busyCommitSteps);
    window.MintAdmin.markBusySend();
    try {
      for (const id of ids) {
        await adminApi(`/essays/${encodeURIComponent(id)}`, {
          method: "DELETE",
          token: s.accessToken,
        });
      }
      const idSet = new Set(ids);
      indexData.ids = indexData.ids.filter((x) => !idSet.has(String(x).padStart(3, "0")));
      essaySelected = new Set();
      const ok = await window.MintAdmin.persistEssayFiles(
        s.accessToken,
        [
          {
            path: "essays/_index.json",
            contentBase64: utf8ToBase64(`${JSON.stringify(indexData, null, 2)}\n`),
          },
        ],
        `Admin: xóa ${n} bài`
      );
      if (!ok) return;
    } catch (error) {
      if (window.MintAdmin && window.MintAdmin.failBusyCheck) window.MintAdmin.failBusyCheck();
      window.alert(error.message || "Không xóa được.");
    }
  }

  function closeOverlay() {
    editBaseline = "";
    if (window.MintWindowStack) window.MintWindowStack.remove(ESSAY_WINDOW_ID);
    if (window.MintAdmin && window.MintAdmin.closeEssayManageToMain) {
      window.MintAdmin.closeEssayManageToMain();
      return;
    }
    editingId = null;
    editIsNew = false;
    editDraft = null;
  }

  async function openOverlay(event) {
    const s = (event && event.detail) || session();
    if (!s || !s.canWrite) return;
    ensureOverlay();
    editingId = null;
    editIsNew = false;
    editDraft = null;
    editBaseline = "";
    essaySelected = new Set();
    if (window.MintAdmin) window.MintAdmin.setEssayManageOpen(true);
    const overlay = document.querySelector("[data-articles-admin-overlay]");
    if (window.MintAdmin && typeof window.MintAdmin.openAdminCluster === "function") {
      window.MintAdmin.openAdminCluster("admin-essay", "[data-articles-admin-overlay]");
    } else if (window.MintD0Cluster) {
      window.MintD0Cluster.open({ id: "admin-essay", panel: overlay });
    } else {
      overlay.hidden = false;
    }
    if (window.MintAdmin && typeof window.MintAdmin.placeAdminShell === "function") {
      window.MintAdmin.placeAdminShell();
    } else {
      window.dispatchEvent(new Event("viewport-refresh"));
    }
    const body = overlay.querySelector("[data-articles-admin-body]");
    if (body) body.innerHTML = `<p class="admin-overlay__muted">Đang tải…</p>`;
    try {
      if (window.MintDataApi && window.MintDataApi.ensureDraftTicket) {
        await window.MintDataApi.ensureDraftTicket().catch(() => {});
      }
      await loadCatalog();
      renderList();
    } catch (error) {
      if (body) {
        body.innerHTML = `<p class="admin-overlay__muted is-error">${error.message || error}</p>`;
      }
    }
    registerEssayWindow();
    /* Không phát mint-admin-change khi chỉ mở popup (lỗi 6): sự kiện đó dành cho
       đổi phiên (login/logout). Phát ở đây làm bật lại menu Xuất bản đang giữ tắt
       và tải lại mọi band. Thanh admin đã cập nhật qua setEssayManageOpen ở trên. */
  }

  window.MintEssayAdmin = { updateListActions: updateEssayListActions };
  window.MintEssayAdminIsDirty = essayIsDirty;

  window.addEventListener("mint-articles-admin-open", openOverlay);
  window.addEventListener("mint-admin-change", () => {
    const overlay = document.querySelector("[data-articles-admin-overlay]");
    if (overlay && !overlay.hidden && !session()) closeOverlay();
  });
})();