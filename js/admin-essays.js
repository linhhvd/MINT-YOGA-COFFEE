/** Admin: Quản lý bài viết (CF essays ánc C — sửa / xóa; Thêm sau). */
(function () {
  const TXT = /\.txt$/i;
  const IMG = /\.(jpe?g|png|gif|webp)$/i;
  const VID = /\.mp4$/i;

  let indexData = { nextId: 1, ids: [] };
  let catalog = [];
  let editingId = null;
  let editDraft = null;
  let dragFrom = -1;

  function cfg() {
    return window.MINT_ADMIN_CONFIG || window.MINT_DATA_CONFIG || {};
  }

  function apiBase() {
    return String(
      cfg().dataApiBase || "https://mint-oauth-exchange.linh-hvd.workers.dev/api"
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

  function assetKind(name) {
    if (TXT.test(name)) return "txt";
    if (IMG.test(name)) return "img";
    if (VID.test(name)) return "video";
    return "other";
  }

  function mediaUrl(id, name) {
    return `${apiBase().replace(/\/api$/, "")}/api/media/essay/${encodeURIComponent(id)}/${encodeURIComponent(name)}`;
  }

  async function loadCatalog() {
    if (!window.MintDataApi) throw new Error("Thiếu MintDataApi.");
    const raw = await window.MintDataApi.essaysIndex();
    if (!raw) throw new Error("Chưa có essays trên CF — chạy migrate.");
    indexData = JSON.parse(raw);
    const ids = Array.isArray(indexData.ids) ? indexData.ids : [];
    catalog = [];
    for (const id of ids) {
      const metaRaw = await window.MintDataApi.essayMeta(id);
      if (!metaRaw) continue;
      const meta = JSON.parse(metaRaw);
      catalog.push({
        id: String(id).padStart(3, "0"),
        title: String(meta.title || "").trim(),
        date: String(meta.date || "").trim(),
        parts: Array.isArray(meta.parts) ? [...meta.parts] : [],
      });
    }
  }

  function ensureOverlay() {
    let overlay = document.querySelector("[data-essay-admin-overlay]");
    if (overlay) return overlay;
    overlay = document.createElement("div");
    overlay.className = "activity-admin-overlay news-admin-overlay essay-admin-overlay";
    overlay.hidden = true;
    overlay.setAttribute("data-essay-admin-overlay", "1");
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-label", "Quản lý bài viết");
    overlay.innerHTML = `
      <button type="button" class="activity-overlay__close" aria-label="Đóng quản lý bài viết" data-essay-admin-close></button>
      <header class="activity-admin-overlay__head">
        <div>
          <h2 class="activity-admin-overlay__title" data-essay-admin-title>Quản lý bài viết</h2>
          <p class="activity-admin-overlay__who" data-essay-admin-overlay-who></p>
        </div>
      </header>
      <div class="activity-admin-overlay__body" data-essay-admin-body></div>
      <div class="activity-admin-overlay__foot" data-essay-admin-foot-list>
        <button type="button" class="activity-admin__btn activity-admin__btn--ghost" data-essay-admin-close-foot>Đóng</button>
      </div>
      <div class="activity-admin-overlay__foot" data-essay-admin-foot-edit hidden>
        <button type="button" class="activity-admin__btn activity-admin__btn--ghost" data-essay-admin-cancel>Hủy</button>
        <button type="button" class="activity-admin__btn activity-admin__btn--primary" data-essay-admin-save>Lưu</button>
      </div>
    `;
    document.documentElement.append(overlay);
    overlay.querySelectorAll("[data-essay-admin-close], [data-essay-admin-close-foot]").forEach((el) => {
      bindActivate(el, closeOverlay);
    });
    bindActivate(overlay.querySelector("[data-essay-admin-cancel]"), () => {
      editingId = null;
      editDraft = null;
      renderList();
    });
    bindActivate(overlay.querySelector("[data-essay-admin-save]"), saveEdit);
    return overlay;
  }

  function setFoot(mode) {
    const listFoot = document.querySelector("[data-essay-admin-foot-list]");
    const editFoot = document.querySelector("[data-essay-admin-foot-edit]");
    if (listFoot) listFoot.hidden = mode !== "list";
    if (editFoot) editFoot.hidden = mode !== "edit";
    const title = document.querySelector("[data-essay-admin-title]");
    if (title) title.textContent = mode === "edit" ? "Sửa bài viết" : "Quản lý bài viết";
  }

  function renderList() {
    setFoot("list");
    const body = document.querySelector("[data-essay-admin-body]");
    if (!body) return;
    body.replaceChildren();
    if (!catalog.length) {
      const p = document.createElement("p");
      p.className = "activity-admin-overlay__muted";
      p.textContent = "Chưa có bài trên CF.";
      body.append(p);
      return;
    }
    const list = document.createElement("div");
    list.className = "essay-admin-list";
    catalog.forEach((item) => {
      const row = document.createElement("div");
      row.className = "essay-admin-row";
      const main = document.createElement("div");
      main.className = "essay-admin-row__main";
      const title = document.createElement("p");
      title.className = "essay-admin-row__title";
      title.textContent = item.title;
      const meta = document.createElement("p");
      meta.className = "essay-admin-row__meta";
      meta.textContent = item.date;
      main.append(title, meta);
      const actions = document.createElement("div");
      actions.className = "essay-admin-row__actions";
      const editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className = "activity-admin__btn activity-admin__btn--edit";
      editBtn.textContent = "Sửa";
      bindActivate(editBtn, () => openEdit(item.id));
      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "activity-admin__btn activity-admin__btn--danger";
      delBtn.textContent = "Xóa";
      bindActivate(delBtn, () => deleteEssay(item.id));
      actions.append(editBtn, delBtn);
      row.append(main, actions);
      list.append(row);
    });
    body.append(list);
  }

  async function openEdit(id) {
    const item = catalog.find((e) => e.id === id);
    if (!item) return;
    editingId = id;
    const texts = {};
    for (const name of item.parts) {
      if (!TXT.test(name)) continue;
      try {
        const res = await fetch(`${mediaUrl(id, name)}?t=${Date.now()}`);
        texts[name] = res.ok ? await res.text() : "";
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
    };
    renderEdit();
  }

  function renderEdit() {
    setFoot("edit");
    const body = document.querySelector("[data-essay-admin-body]");
    if (!body || !editDraft) return;
    body.replaceChildren();
    const form = document.createElement("form");
    form.className = "news-admin-form essay-admin-form";
    form.innerHTML = `
      <label class="news-admin-form__field">
        <span>Tiêu đề</span>
        <input type="text" data-essay-field="title" value="">
      </label>
      <label class="news-admin-form__field">
        <span>Ngày đăng (d/m/y)</span>
        <input type="text" data-essay-field="date" value="">
      </label>
      <p class="activity-admin-overlay__muted">Kéo thả để đổi thứ tự khối. (Thêm bài / thêm ảnh mới — sau.)</p>
    `;
    form.querySelector('[data-essay-field="title"]').value = editDraft.title;
    form.querySelector('[data-essay-field="date"]').value = editDraft.date;
    const grid = document.createElement("div");
    grid.className = "essay-admin-parts";
    grid.setAttribute("data-essay-parts", "1");
    editDraft.parts.forEach((name, index) => {
      grid.append(buildPartRow(name, index));
    });
    form.append(grid);
    body.append(form);
    wirePartDrag(grid);
  }

  function buildPartRow(name, index) {
    const row = document.createElement("div");
    row.className = "essay-admin-part";
    row.draggable = true;
    row.dataset.index = String(index);
    const handle = document.createElement("span");
    handle.className = "essay-admin-part__handle";
    handle.textContent = "⋮⋮";
    handle.setAttribute("aria-hidden", "true");
    const label = document.createElement("span");
    label.className = "essay-admin-part__name";
    label.textContent = name;
    const body = document.createElement("div");
    body.className = "essay-admin-part__body";
    const kind = assetKind(name);
    if (kind === "txt") {
      const ta = document.createElement("textarea");
      ta.rows = 6;
      ta.value = editDraft.texts[name] || "";
      ta.dataset.partName = name;
      body.append(ta);
    } else if (kind === "img") {
      const img = document.createElement("img");
      img.src = `${mediaUrl(editingId, name)}?t=${Date.now()}`;
      img.alt = "";
      img.loading = "lazy";
      body.append(img);
    } else if (kind === "video") {
      const p = document.createElement("p");
      p.className = "activity-admin-overlay__muted";
      p.textContent = "Video (chỉ xem)";
      body.append(p);
    } else {
      body.textContent = name;
    }
    const del = document.createElement("button");
    del.type = "button";
    del.className = "activity-admin__btn activity-admin__btn--danger essay-admin-part__remove";
    del.textContent = "Xóa khối";
    bindActivate(del, () => {
      if (!window.confirm("Xóa khối này khỏi bài? File trên host vẫn giữ đến khi Lưu.")) return;
      editDraft.parts.splice(index, 1);
      delete editDraft.texts[name];
      renderEdit();
    });
    row.append(handle, label, body, del);
    return row;
  }

  function wirePartDrag(grid) {
    grid.addEventListener("dragstart", (e) => {
      const row = e.target.closest(".essay-admin-part");
      if (!row) return;
      dragFrom = Number(row.dataset.index);
      e.dataTransfer.effectAllowed = "move";
    });
    grid.addEventListener("dragover", (e) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
    });
    grid.addEventListener("drop", (e) => {
      e.preventDefault();
      const row = e.target.closest(".essay-admin-part");
      if (!row || dragFrom < 0) return;
      const to = Number(row.dataset.index);
      if (to === dragFrom) return;
      const [moved] = editDraft.parts.splice(dragFrom, 1);
      editDraft.parts.splice(to, 0, moved);
      dragFrom = -1;
      renderEdit();
    });
  }

  async function saveEdit() {
    const s = session();
    if (!s || !s.accessToken || !editDraft || !editingId) return;
    const form = document.querySelector(".essay-admin-form");
    const title = form.querySelector('[data-essay-field="title"]').value.trim();
    const date = form.querySelector('[data-essay-field="date"]').value.trim();
    if (!title || !date) {
      window.alert("Cần tiêu đề và ngày đăng.");
      return;
    }
    form.querySelectorAll("textarea[data-part-name]").forEach((ta) => {
      editDraft.texts[ta.dataset.partName] = ta.value;
    });
    const meta = { title, date, parts: editDraft.parts };
    const baseline = editDraft.baselineParts || [];
    const removed = baseline.filter((name) => !editDraft.parts.includes(name));
    for (const name of removed) {
      try {
        await adminApi(
          `/media/essay/${encodeURIComponent(editingId)}/${encodeURIComponent(name)}`,
          { method: "DELETE", token: s.accessToken }
        );
      } catch (error) {
        /* 404 = đã mất trên R2 */
      }
    }
    const files = [
      {
        path: `essays/${editingId}/_meta.json`,
        contentBase64: utf8ToBase64(`${JSON.stringify(meta, null, 2)}\n`),
      },
    ];
    editDraft.parts.forEach((name) => {
      if (TXT.test(name)) {
        files.push({
          path: `essays/${editingId}/${name}`,
          contentBase64: utf8ToBase64(`${editDraft.texts[name] || ""}\n`),
        });
      }
    });
    try {
      const ok = await window.MintAdmin.persistEssayFiles(
        s.accessToken,
        files,
        `Admin: sửa bài ${editingId}`
      );
      if (!ok) return;
      editingId = null;
      editDraft = null;
    } catch (error) {
      window.alert(error.message || "Không lưu được.");
    }
  }

  async function deleteEssay(id) {
    const s = session();
    if (!s || !s.accessToken) return;
    const item = catalog.find((e) => e.id === id);
    if (!item) return;
    if (!window.confirm(`Xóa bài «${item.title}»? Không hoàn tác.`)) return;
    try {
      await adminApi(`/essays/${encodeURIComponent(id)}`, {
        method: "DELETE",
        token: s.accessToken,
      });
      indexData.ids = indexData.ids.filter((x) => String(x).padStart(3, "0") !== id);
      const ok = await window.MintAdmin.persistEssayFiles(
        s.accessToken,
        [
          {
            path: "essays/_index.json",
            contentBase64: utf8ToBase64(`${JSON.stringify(indexData, null, 2)}\n`),
          },
        ],
        `Admin: xóa bài ${id}`
      );
      if (!ok) return;
    } catch (error) {
      window.alert(error.message || "Không xóa được.");
    }
  }

  function closeOverlay() {
    if (window.MintAdmin && window.MintAdmin.closeEssayManageToMain) {
      window.MintAdmin.closeEssayManageToMain();
      return;
    }
    editingId = null;
    editDraft = null;
  }

  async function openOverlay(event) {
    const s = (event && event.detail) || session();
    if (!s || !s.canWrite) return;
    ensureOverlay();
    if (window.MintAdmin) window.MintAdmin.setEssayManageOpen(true);
    const overlay = document.querySelector("[data-essay-admin-overlay]");
    overlay.hidden = false;
    const body = overlay.querySelector("[data-essay-admin-body]");
    if (body) body.innerHTML = `<p class="activity-admin-overlay__muted">Đang tải…</p>`;
    try {
      await loadCatalog();
      renderList();
    } catch (error) {
      if (body) {
        body.innerHTML = `<p class="activity-admin-overlay__muted is-error">${error.message || error}</p>`;
      }
    }
    window.dispatchEvent(new CustomEvent("mint-admin-change", { detail: s }));
  }

  window.addEventListener("mint-essay-admin-open", openOverlay);
  window.addEventListener("mint-admin-change", () => {
    const overlay = document.querySelector("[data-essay-admin-overlay]");
    if (overlay && !overlay.hidden && !session()) closeOverlay();
  });
})();