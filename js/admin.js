(() => {
  const ACTIVITY_DIR = "data/ảnh hoạt động";
  const MAX_EDGE = 1800;
  const WEBP_QUALITY = 0.82;
  const IMAGE_ACCEPT = /\.(jpe?g|png|gif|webp)$/i;
  /** MIME ảnh nhận (iPhone camera hay trả type, đuôi có thể lạ). */
  const IMAGE_MIME = /^(image\/jpeg|image\/png|image\/gif|image\/webp)$/i;

  function isAcceptableImageFile(file) {
    if (!file) return false;
    if (IMAGE_ACCEPT.test(file.name || "")) return true;
    if (IMAGE_MIME.test(file.type || "")) return true;
    return false;
  }
  const PAGES_POLL_MS = 4000;
  const PAGES_POLL_TIMEOUT_MS = 5 * 60 * 1000;

  const cfg = () => window.MINT_ADMIN_CONFIG || {};
  let manageOpen = false;
  let busy = false;
  let panelYear = "";
  /** Hàng đợi ghi Git — tránh 2 commit song song (iPhone hay double-fire). */
  let gitWriteTail = Promise.resolve();

  function withGitWrite(task) {
    const run = gitWriteTail.then(task, task);
    gitWriteTail = run.then(
      () => undefined,
      () => undefined
    );
    return run;
  }

  /** Khóa drop / chọn file / gỡ / đổi năm tới khi xong (hoặc reload). */
  function setBusy(on) {
    busy = Boolean(on);
    const panel = document.querySelector("[data-admin-panel]");
    if (panel) {
      panel.classList.toggle("is-busy", busy);
      panel.setAttribute("aria-busy", busy ? "true" : "false");
    }
    const drop = document.querySelector("[data-admin-drop]");
    if (drop) {
      drop.classList.toggle("is-busy", busy);
      drop.setAttribute("aria-disabled", busy ? "true" : "false");
      drop.tabIndex = busy ? -1 : 0;
    }
    const input = document.querySelector("[data-admin-file]");
    if (input) input.disabled = busy;
    const cameraBtn = document.querySelector("[data-admin-camera-btn]");
    if (cameraBtn) cameraBtn.disabled = busy;
    const yearSelect = document.querySelector("[data-admin-year]");
    if (yearSelect) yearSelect.disabled = busy;
    document.querySelectorAll("[data-remove-name]").forEach((btn) => {
      btn.disabled = busy;
    });
  }

  /** Origin site trên Pages (project site). */
  function pagesBaseUrl() {
    const fromCfg = String(cfg().pagesBase || "").replace(/\/$/, "");
    if (fromCfg) return fromCfg;
    if (typeof location !== "undefined" && /\.github\.io$/i.test(location.hostname)) {
      const seg = location.pathname.split("/").filter(Boolean)[0];
      return seg ? `${location.origin}/${seg}` : location.origin;
    }
    return "https://linhhvd.github.io/MINT-YOGA-COFFEE";
  }

  function mediaPublicUrl(year, name) {
    const rel = `${ACTIVITY_DIR}/${year}/${name}`
      .split("/")
      .map((p) => encodeURIComponent(p))
      .join("/");
    return `${pagesBaseUrl()}/${rel}`;
  }

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  /**
   * Chờ Pages phục vụ (hoặc ngừng phục vụ) file công khai, rồi reload.
   * expectOk=true: upload; false: remove (chờ 404).
   */
  async function waitPagesThenReload(url, expectOk, label) {
    const start = Date.now();
    let n = 0;
    while (Date.now() - start < PAGES_POLL_TIMEOUT_MS) {
      n += 1;
      const sec = Math.round((Date.now() - start) / 1000);
      setStatus(
        `${label} Đang chờ Pages cập nhật… (${sec}s, lần ${n})` +
          (expectOk ? "" : " — chờ file biến mất")
      );
      try {
        const res = await fetch(`${url}${url.includes("?") ? "&" : "?"}t=${Date.now()}`, {
          method: "GET",
          cache: "no-store",
        });
        if (expectOk && res.ok) {
          setStatus("Pages đã có bản mới — đang tải lại trang…");
          await sleep(400);
          window.location.reload();
          return true;
        }
        if (!expectOk && (res.status === 404 || res.status === 403)) {
          setStatus("Pages đã gỡ file — đang tải lại trang…");
          await sleep(400);
          window.location.reload();
          return true;
        }
      } catch (error) {
        /* thử lại */
      }
      await sleep(PAGES_POLL_MS);
    }
        setStatus(
      `${label} Hết thời gian chờ Pages. Bấm F5 sau khi site cập nhật.`,
      true
    );
    setBusy(false);
    return false;
  }

  function storageKey() {
    return cfg().storageKey || "mint.admin.github";
  }

  function readSession() {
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

  function writeSession(data) {
    sessionStorage.setItem(storageKey(), JSON.stringify(data));
  }

  function clearSession() {
    sessionStorage.removeItem(storageKey());
    sessionStorage.removeItem(`${storageKey()}.oauth_state`);
  }

  function setStatus(text, isError) {
    const el = document.querySelector("[data-admin-status]");
    if (!el) return;
    el.textContent = text || "";
    el.hidden = !text;
    el.classList.toggle("is-error", Boolean(isError));
  }

  function updateChrome(session) {
    const root = document.querySelector("[data-admin-bar]");
    if (!root) return;
    const loggedIn = Boolean(session && session.accessToken);
    const canWrite = Boolean(session && session.canWrite);
    root.dataset.state = loggedIn ? (canWrite ? "admin" : "readonly") : "guest";
    const loginBtn = root.querySelector("[data-admin-login]");
    const logoutBtn = root.querySelector("[data-admin-logout]");
    const manageBtn = root.querySelector("[data-admin-manage]");
    const who = root.querySelector("[data-admin-who]");
    if (loginBtn) loginBtn.hidden = loggedIn;
    if (logoutBtn) logoutBtn.hidden = !loggedIn;
    if (manageBtn) {
      manageBtn.hidden = !canWrite;
      manageBtn.disabled = !canWrite;
      manageBtn.textContent = manageOpen ? "Đóng quản lý" : "Quản lý ảnh";
    }
    if (who) {
      if (loggedIn) {
        who.hidden = false;
        who.textContent = canWrite
          ? `Admin · ${session.login || "GitHub"}`
          : `Đã vào · ${session.login || "GitHub"} (không có quyền ghi)`;
      } else {
        who.hidden = true;
        who.textContent = "";
      }
    }
    const panel = document.querySelector("[data-admin-panel]");
    if (panel) panel.hidden = !(canWrite && manageOpen);
  }

  function apiHeaders(token, jsonBody) {
    const headers = {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": "2022-11-28",
    };
    if (jsonBody) headers["Content-Type"] = "application/json";
    return headers;
  }

  async function githubJson(path, token, options = {}) {
    const res = await fetch(`https://api.github.com${path}`, {
      method: options.method || "GET",
      headers: apiHeaders(token, Boolean(options.body)),
      body: options.body ? JSON.stringify(options.body) : undefined,
    });
    if (res.status === 204) return null;
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.message || `github_${res.status}`);
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  function contentsApiPath(relPath) {
    return relPath
      .split("/")
      .filter(Boolean)
      .map((p) => encodeURIComponent(p))
      .join("/");
  }

  function yearDir(year) {
    return `${ACTIVITY_DIR}/${year}`;
  }

  function metaPath(year) {
    return `${yearDir(year)}/_meta.json`;
  }

  function listPath(year) {
    return `${yearDir(year)}/_list.txt`;
  }

  function rootListPath() {
    return `${ACTIVITY_DIR}/_list.txt`;
  }

  function padId(n) {
    return String(n).padStart(4, "0");
  }

  function parseListText(text) {
    return String(text || "")
      .replace(/^\uFEFF/, "")
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((name) => name && name !== "_list.txt" && name !== "_meta.json");
  }

  function idsFromNames(names) {
    return names
      .map((name) => {
        const m = String(name).match(/^(\d{4,})\./);
        return m ? parseInt(m[1], 10) : 0;
      })
      .filter((n) => n > 0);
  }

  async function getFileIfExists(token, relPath) {
    const { owner, repo } = cfg();
    try {
      return await githubJson(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${contentsApiPath(
          relPath
        )}`,
        token
      );
    } catch (error) {
      if (error.status === 404) return null;
      throw error;
    }
  }

  function decodeContent(file) {
    if (!file || !file.content) return "";
    try {
      return decodeURIComponent(escape(atob(file.content.replace(/\n/g, ""))));
    } catch (error) {
      return atob(file.content.replace(/\n/g, ""));
    }
  }

  function utf8ToBase64(text) {
    const bytes = new TextEncoder().encode(text);
    let bin = "";
    bytes.forEach((b) => {
      bin += String.fromCharCode(b);
    });
    return btoa(bin);
  }

  function bytesToBase64(bytes) {
    let bin = "";
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
    }
    return btoa(bin);
  }

  async function commitFiles(token, files, message) {
    return withGitWrite(async () => {
      const { owner, repo } = cfg();
      const o = encodeURIComponent(owner);
      const r = encodeURIComponent(repo);
      const maxAttempts = 6;
      let lastError = null;
      for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
        try {
          const ref = await githubJson(`/repos/${o}/${r}/git/ref/heads/main`, token);
          const baseSha = ref.object.sha;
          const baseCommit = await githubJson(`/repos/${o}/${r}/git/commits/${baseSha}`, token);
          const treeItems = [];
          for (const file of files) {
            if (file.delete) {
              treeItems.push({
                path: file.path,
                mode: "100644",
                type: "blob",
                sha: null,
              });
              continue;
            }
            const blob = await githubJson(`/repos/${o}/${r}/git/blobs`, token, {
              method: "POST",
              body: {
                content: file.contentBase64,
                encoding: "base64",
              },
            });
            treeItems.push({
              path: file.path,
              mode: "100644",
              type: "blob",
              sha: blob.sha,
            });
          }
          const tree = await githubJson(`/repos/${o}/${r}/git/trees`, token, {
            method: "POST",
            body: {
              base_tree: baseCommit.tree.sha,
              tree: treeItems,
            },
          });
          const commit = await githubJson(`/repos/${o}/${r}/git/commits`, token, {
            method: "POST",
            body: {
              message,
              tree: tree.sha,
              parents: [baseSha],
            },
          });
          // Lần cuối sau FF: force (site chỉ admin một người). Các lần trước không force.
          const useForce = attempt >= maxAttempts - 1;
          await githubJson(`/repos/${o}/${r}/git/refs/heads/main`, token, {
            method: "PATCH",
            body: { sha: commit.sha, force: useForce },
          });
          return commit.sha;
        } catch (error) {
          lastError = error;
          const msg = String((error && error.message) || "");
          const ff =
            error &&
            (error.status === 409 ||
              error.status === 422 ||
              /fast.?forward/i.test(msg) ||
              /not a fast forward/i.test(msg));
          if (!ff || attempt === maxAttempts) throw error;
          await sleep(500 * attempt);
        }
      }
      throw lastError || new Error("commit_failed");
    });
  }

  async function loadYearState(token, year) {
    const listFile = await getFileIfExists(token, listPath(year));
    const metaFile = await getFileIfExists(token, metaPath(year));
    const names = listFile ? parseListText(decodeContent(listFile)) : [];
    let nextId = 1;
    if (metaFile) {
      try {
        const meta = JSON.parse(decodeContent(metaFile));
        if (meta && Number.isFinite(meta.nextId) && meta.nextId >= 1) nextId = Math.floor(meta.nextId);
      } catch (error) {
        /* ignore */
      }
    }
    const maxExisting = Math.max(0, ...idsFromNames(names));
    // Thư mục có thể còn file đã gỡ khỏi list — quét API để không tái dùng số.
    const { owner, repo } = cfg();
    try {
      const listing = await githubJson(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${contentsApiPath(
          yearDir(year)
        )}`,
        token
      );
      if (Array.isArray(listing)) {
        const fromDir = idsFromNames(listing.map((item) => item.name));
        const maxDir = Math.max(0, ...fromDir);
        nextId = Math.max(nextId, maxDir + 1, maxExisting + 1);
      } else {
        nextId = Math.max(nextId, maxExisting + 1);
      }
    } catch (error) {
      nextId = Math.max(nextId, maxExisting + 1);
    }
    return { names, nextId, folderExists: Boolean(listFile) || names.length > 0 };
  }

  async function ensureRootYear(token, year) {
    const root = await getFileIfExists(token, rootListPath());
    const years = root ? parseListText(decodeContent(root)) : [];
    if (years.includes(year)) return null;
    const next = [year, ...years.filter((y) => y !== year)];
    return {
      path: rootListPath(),
      contentBase64: utf8ToBase64(`${next.join("\n")}\n`),
    };
  }

  /** Đọc DateTimeOriginal JPEG nếu có → Date; không thì null. */
  function exifDateFromJpeg(buffer) {
    const view = new DataView(buffer);
    if (view.byteLength < 4 || view.getUint16(0) !== 0xffd8) return null;
    let offset = 2;
    while (offset + 4 < view.byteLength) {
      if (view.getUint8(offset) !== 0xff) break;
      const marker = view.getUint8(offset + 1);
      const size = view.getUint16(offset + 2);
      if (marker === 0xe1) {
        const start = offset + 4;
        const exifHeader = String.fromCharCode(
          view.getUint8(start),
          view.getUint8(start + 1),
          view.getUint8(start + 2),
          view.getUint8(start + 3)
        );
        if (exifHeader !== "Exif") break;
        const tiff = start + 6;
        const little = view.getUint16(tiff) === 0x4949;
        const u16 = (o) => (little ? view.getUint16(o, true) : view.getUint16(o, false));
        const u32 = (o) => (little ? view.getUint32(o, true) : view.getUint32(o, false));
        const ifd0 = tiff + u32(tiff + 4);
        const entries0 = u16(ifd0);
        let exifOffset = 0;
        for (let i = 0; i < entries0; i += 1) {
          const e = ifd0 + 2 + i * 12;
          if (u16(e) === 0x8769) exifOffset = u32(e + 8);
        }
        if (!exifOffset) break;
        const ifdExif = tiff + exifOffset;
        const entries = u16(ifdExif);
        for (let i = 0; i < entries; i += 1) {
          const e = ifdExif + 2 + i * 12;
          if (u16(e) !== 0x9003) continue;
          const type = u16(e + 2);
          const count = u32(e + 4);
          const valOff = u32(e + 8);
          if (type !== 2 || count < 19) continue;
          let s = "";
          for (let c = 0; c < count - 1; c += 1) s += String.fromCharCode(view.getUint8(tiff + valOff + c));
          // "YYYY:MM:DD HH:MM:SS"
          const m = s.match(/^(\d{4}):(\d{2}):(\d{2})/);
          if (!m) return null;
          return new Date(`${m[1]}-${m[2]}-${m[3]}T12:00:00+07:00`);
        }
        break;
      }
      if (marker === 0xda) break;
      offset += 2 + size;
    }
    return null;
  }

  function vietnamNow() {
    const fmt = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Ho_Chi_Minh",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    const parts = fmt.formatToParts(new Date());
    const y = parts.find((p) => p.type === "year").value;
    const mo = parts.find((p) => p.type === "month").value;
    const d = parts.find((p) => p.type === "day").value;
    return new Date(`${y}-${mo}-${d}T12:00:00+07:00`);
  }

  async function takenDateForFile(file) {
    if (/\.jpe?g$/i.test(file.name)) {
      const buf = await file.arrayBuffer();
      const fromExif = exifDateFromJpeg(buf);
      if (fromExif && !Number.isNaN(fromExif.getTime())) return fromExif;
    }
    return vietnamNow();
  }

  function yearFromDate(date) {
    const fmt = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Ho_Chi_Minh",
      year: "numeric",
    });
    return fmt.format(date);
  }

  function loadImageFromFile(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        resolve(img);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("Không đọc được ảnh"));
      };
      img.src = url;
    });
  }

  async function fileToWebpBytes(file) {
    const img = await loadImageFromFile(file);
    const w0 = img.naturalWidth || img.width;
    const h0 = img.naturalHeight || img.height;
    const scale = Math.min(1, MAX_EDGE / Math.max(w0, h0));
    const w = Math.max(1, Math.round(w0 * scale));
    const h = Math.max(1, Math.round(h0 * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0, w, h);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/webp", WEBP_QUALITY));
    if (!blob) throw new Error("Trình duyệt không encode được WebP");
    const buf = await blob.arrayBuffer();
    return new Uint8Array(buf);
  }

  async function refreshPermissions(session) {
    if (!session || !session.accessToken) return null;
    const { owner, repo } = cfg();
    const user = await githubJson("/user", session.accessToken);
    let canWrite = false;
    try {
      const perm = await githubJson(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/collaborators/${encodeURIComponent(
          user.login
        )}/permission`,
        session.accessToken
      );
      const level = String(perm.permission || "").toLowerCase();
      canWrite = level === "admin" || level === "write" || level === "maintain";
    } catch (error) {
      canWrite = String(user.login || "").toLowerCase() === String(owner || "").toLowerCase();
    }
    const next = {
      accessToken: session.accessToken,
      login: user.login,
      avatar: user.avatar_url || "",
      canWrite,
      checkedAt: Date.now(),
    };
    writeSession(next);
    return next;
  }

  function beginLogin() {
    const { clientId, redirectUri, scope, exchangeUrl } = cfg();
    if (!clientId || !redirectUri) {
      setStatus("Thiếu cấu hình OAuth (clientId / redirectUri).", true);
      return;
    }
    if (!exchangeUrl) {
      setStatus("Chưa có exchangeUrl Worker.", true);
      return;
    }
    const state =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `s${Date.now()}${Math.random().toString(16).slice(2)}`;
    sessionStorage.setItem(`${storageKey()}.oauth_state`, state);
    const url = new URL("https://github.com/login/oauth/authorize");
    url.searchParams.set("client_id", clientId);
    url.searchParams.set("redirect_uri", redirectUri);
    url.searchParams.set("scope", scope || "public_repo");
    url.searchParams.set("state", state);
    window.location.assign(url.toString());
  }

  function logout() {
    manageOpen = false;
    stopInPageCamera();
    clearSession();
    updateChrome(null);
    setStatus("Đã đăng xuất.");
    window.dispatchEvent(new CustomEvent("mint-admin-change", { detail: null }));
  }

  async function renderFileList(token, year) {
    const listEl = document.querySelector("[data-admin-files]");
    if (!listEl) return;
    listEl.innerHTML = `<li class="activity-admin__muted">Đang tải list ${year}…</li>`;
    try {
      const state = await loadYearState(token, year);
      if (!state.names.length) {
        listEl.innerHTML = `<li class="activity-admin__muted">Chưa có ảnh trong list ${year}.</li>`;
        return;
      }
      listEl.replaceChildren();
      state.names.forEach((name) => {
        const li = document.createElement("li");
        li.className = "activity-admin__file";
        const label = document.createElement("span");
        label.textContent = name;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "activity-admin__btn activity-admin__btn--danger";
        btn.textContent = "Gỡ";
        btn.dataset.removeName = name;
        btn.disabled = busy;
        btn.addEventListener("click", () => removeMedia(year, name));
        li.append(label, btn);
        listEl.append(li);
      });
    } catch (error) {
      listEl.innerHTML = `<li class="activity-admin__muted is-error">Không tải list: ${error.message}</li>`;
    }
  }

  async function fillYearSelect(token) {
    const select = document.querySelector("[data-admin-year]");
    if (!select) return;
    const root = await getFileIfExists(token, rootListPath());
    const years = root ? parseListText(decodeContent(root)) : [];
    const currentY = yearFromDate(vietnamNow());
    if (!years.includes(currentY)) years.unshift(currentY);
    const unique = [...new Set(years)];
    select.replaceChildren();
    unique.forEach((y) => {
      const opt = document.createElement("option");
      opt.value = y;
      opt.textContent = y;
      select.append(opt);
    });
    panelYear = panelYear && unique.includes(panelYear) ? panelYear : unique[0];
    select.value = panelYear;
  }

  async function openManage() {
    const session = readSession();
    if (!session || !session.canWrite || busy) return;
    manageOpen = !manageOpen;
    updateChrome(session);
    if (!manageOpen) {
      setStatus("");
      return;
    }
    setStatus("Chế độ quản lý: drop ảnh hoặc gỡ khỏi list.");
    try {
      await fillYearSelect(session.accessToken);
      await renderFileList(session.accessToken, panelYear);
    } catch (error) {
      setStatus(error.message || "Không mở được panel.", true);
    }
  }

  async function uploadFiles(fileList) {
    const session = readSession();
    if (!session || !session.canWrite) return;
    // Khóa đồng bộ ngay — trước mọi await (tránh double-fire trên iPhone).
    if (busy) return;
    setBusy(true);

    const files = [...fileList].filter((f) => isAcceptableImageFile(f));
    const skipped = [...fileList].length - files.length;
    if (!files.length) {
      setStatus(
        "Chỉ nhận jpg/png/gif/webp. Ảnh HEIC từ camera: trong Cài đặt iPhone → Camera → Định dạng → 'Tương thích nhất' (JPEG).",
        true
      );
      setBusy(false);
      return;
    }
    setStatus(`Đang xử lý ${files.length} ảnh…`);
    let lastYear = "";
    let lastName = "";
    try {
      // Gom mọi ảnh → một commit.
      const yearStates = new Map();
      const changesByPath = new Map();
      const addedNames = [];
      const rootYears = new Set();

      async function yearState(year) {
        if (!yearStates.has(year)) {
          const remote = await loadYearState(session.accessToken, year);
          yearStates.set(year, {
            names: [...remote.names],
            nextId: remote.nextId,
          });
        }
        return yearStates.get(year);
      }

      for (let i = 0; i < files.length; i += 1) {
        const file = files[i];
        setStatus(`Ảnh ${i + 1}/${files.length}: ${file.name}…`);
        const taken = await takenDateForFile(file);
        const year = yearFromDate(taken);
        panelYear = year;
        rootYears.add(year);
        const yearSelect = document.querySelector("[data-admin-year]");
        if (yearSelect) {
          if (![...yearSelect.options].some((o) => o.value === year)) {
            const opt = document.createElement("option");
            opt.value = year;
            opt.textContent = year;
            yearSelect.prepend(opt);
          }
          yearSelect.value = year;
        }
        const webp = await fileToWebpBytes(file);
        const state = await yearState(year);
        const id = state.nextId;
        state.nextId = id + 1;
        const fileName = `${padId(id)}.webp`;
        state.names.push(fileName);
        changesByPath.set(`${yearDir(year)}/${fileName}`, {
          path: `${yearDir(year)}/${fileName}`,
          contentBase64: bytesToBase64(webp),
        });
        lastYear = year;
        lastName = fileName;
        addedNames.push(`${year}/${fileName}`);
      }

      for (const [year, state] of yearStates) {
        changesByPath.set(listPath(year), {
          path: listPath(year),
          contentBase64: utf8ToBase64(
            state.names.length ? `${state.names.join("\n")}\n` : ""
          ),
        });
        changesByPath.set(metaPath(year), {
          path: metaPath(year),
          contentBase64: utf8ToBase64(
            `${JSON.stringify({ nextId: state.nextId }, null, 2)}\n`
          ),
        });
      }

      // Root list: đọc 1 lần, thêm mọi năm mới (tránh ghi đè khi nhiều năm trong 1 batch).
      const root = await getFileIfExists(session.accessToken, rootListPath());
      let rootYearsList = root ? parseListText(decodeContent(root)) : [];
      let rootChanged = false;
      [...rootYears].forEach((year) => {
        if (!rootYearsList.includes(year)) {
          rootYearsList = [year, ...rootYearsList.filter((y) => y !== year)];
          rootChanged = true;
        }
      });
      if (rootChanged) {
        changesByPath.set(rootListPath(), {
          path: rootListPath(),
          contentBase64: utf8ToBase64(`${rootYearsList.join("\n")}\n`),
        });
      }

      setStatus(`Đang commit ${files.length} ảnh lên GitHub…`);
      await commitFiles(
        session.accessToken,
        [...changesByPath.values()],
        `Admin: thêm ${addedNames.join(", ")}`
      );

      const summary =
        `Đã commit ${files.length} ảnh` +
        (skipped ? ` (bỏ ${skipped} file không phải ảnh)` : "") +
        ".";
      await fillYearSelect(session.accessToken);
      await renderFileList(session.accessToken, panelYear);
      if (lastYear && lastName) {
        await waitPagesThenReload(mediaPublicUrl(lastYear, lastName), true, summary);
      } else {
        setStatus(summary);
      }
    } catch (error) {
      const msg = String((error && error.message) || "Upload thất bại.");
      setStatus(
        /fast.?forward/i.test(msg)
          ? "GitHub bận cập nhật nhánh — thử lại lần nữa (chọn lại ảnh)."
          : msg,
        true
      );
      setBusy(false);
    }
    // Thành công: giữ khóa tới khi Pages poll → reload.
  }

  async function removeMedia(year, name) {
    const session = readSession();
    if (!session || !session.canWrite) return;
    if (busy) return;
    if (!window.confirm(`Gỡ ${name} khỏi năm ${year}? Số thứ tự sẽ không dùng lại.`)) return;
    setBusy(true);
    setStatus(`Đang gỡ ${name}…`);
    try {
      const state = await loadYearState(session.accessToken, year);
      const newList = state.names.filter((n) => n !== name);
      // Giữ nextId ≥ max(đã dùng)+1 — không giảm khi xóa.
      const nextId = Math.max(state.nextId, Math.max(0, ...idsFromNames(state.names)) + 1);
      // Một commit: xóa file + cập nhật list/meta (không DELETE API riêng).
      await commitFiles(
        session.accessToken,
        [
          { path: `${yearDir(year)}/${name}`, delete: true },
          {
            path: listPath(year),
            contentBase64: utf8ToBase64(newList.length ? `${newList.join("\n")}\n` : ""),
          },
          {
            path: metaPath(year),
            contentBase64: utf8ToBase64(`${JSON.stringify({ nextId }, null, 2)}\n`),
          },
        ],
        `Admin: gỡ ${name} khỏi list ảnh hoạt động ${year}`
      );
      await renderFileList(session.accessToken, year);
      await waitPagesThenReload(
        mediaPublicUrl(year, name),
        false,
        `Đã gỡ ${name}.`
      );
      // Thành công: giữ khóa tới reload.
    } catch (error) {
      setStatus(error.message || "Gỡ thất bại.", true);
      setBusy(false);
    }
  }

  let cameraStream = null;

  function stopInPageCamera() {
    if (cameraStream) {
      cameraStream.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch (error) {
          /* ignore */
        }
      });
      cameraStream = null;
    }
    const modal = document.querySelector("[data-admin-cam-modal]");
    const video = modal && modal.querySelector("[data-admin-cam-video]");
    if (video) video.srcObject = null;
    if (modal) modal.hidden = true;
    document.body.classList.remove("is-admin-cam-open");
  }

  function ensureCameraModal() {
    let modal = document.querySelector("[data-admin-cam-modal]");
    if (modal) return modal;
    modal = document.createElement("div");
    modal.className = "activity-admin-cam";
    modal.hidden = true;
    modal.setAttribute("data-admin-cam-modal", "1");
    modal.innerHTML = `
      <div class="activity-admin-cam__backdrop" data-admin-cam-close="1"></div>
      <div class="activity-admin-cam__sheet" role="dialog" aria-modal="true" aria-label="Chụp ảnh">
        <video class="activity-admin-cam__video" data-admin-cam-video playsinline webkit-playsinline muted autoplay></video>
        <p class="activity-admin-cam__status" data-admin-cam-status hidden></p>
        <div class="activity-admin-cam__actions">
          <button type="button" class="activity-admin__btn" data-admin-cam-close="1">Đóng</button>
          <button type="button" class="activity-admin__btn activity-admin__btn--primary" data-admin-cam-shot>Chụp</button>
        </div>
      </div>
    `;
    document.body.append(modal);
    modal.addEventListener("click", (event) => {
      if (event.target.closest("[data-admin-cam-close]")) stopInPageCamera();
    });
    modal.querySelector("[data-admin-cam-shot]").addEventListener("click", async () => {
      const video = modal.querySelector("[data-admin-cam-video]");
      const status = modal.querySelector("[data-admin-cam-status]");
      if (!video || !video.videoWidth) {
        if (status) {
          status.hidden = false;
          status.textContent = "Camera chưa sẵn sàng — đợi hình hiện rồi chụp.";
        }
        return;
      }
      const canvas = document.createElement("canvas");
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      canvas.getContext("2d").drawImage(video, 0, 0);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
      if (!blob) {
        if (status) {
          status.hidden = false;
          status.textContent = "Không lấy được khung hình.";
        }
        return;
      }
      stopInPageCamera();
      const file = new File([blob], `capture-${Date.now()}.jpg`, { type: "image/jpeg" });
      uploadFiles([file]);
    });
    return modal;
  }

  async function openInPageCamera() {
    if (busy) return;
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== "function") {
      setStatus("Trình duyệt không hỗ trợ camera trong trang. Dùng Thư viện / File.", true);
      return;
    }
    if (cameraStream) {
      cameraStream.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch (error) {
          /* ignore */
        }
      });
      cameraStream = null;
    }
    const modal = ensureCameraModal();
    const video = modal.querySelector("[data-admin-cam-video]");
    const status = modal.querySelector("[data-admin-cam-status]");
    const shotBtn = modal.querySelector("[data-admin-cam-shot]");
    if (video) video.srcObject = null;
    if (status) {
      status.hidden = false;
      status.textContent = "Đang mở camera…";
    }
    if (shotBtn) shotBtn.disabled = true;
    modal.hidden = false;
    document.body.classList.add("is-admin-cam-open");
    try {
      cameraStream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
      });
      video.srcObject = cameraStream;
      video.setAttribute("playsinline", "");
      video.muted = true;
      await video.play();
      if (status) status.hidden = true;
      if (shotBtn) shotBtn.disabled = false;
    } catch (error) {
      if (status) {
        status.hidden = false;
        status.textContent =
          "Không mở được camera. Trong Safari: aA → … → Website Settings → Camera → Allow, hoặc dùng Thư viện / File.";
      }
      if (shotBtn) shotBtn.disabled = true;
    }
  }

  function bindPanel() {
    const drop = document.querySelector("[data-admin-drop]");
    const input = document.querySelector("[data-admin-file]");
    const cameraBtn = document.querySelector("[data-admin-camera-btn]");
    const yearSelect = document.querySelector("[data-admin-year]");
    if (yearSelect) {
      yearSelect.addEventListener("change", async () => {
        if (busy) return;
        panelYear = yearSelect.value;
        const session = readSession();
        if (session) await renderFileList(session.accessToken, panelYear);
      });
    }
    if (input) {
      input.addEventListener("change", () => {
        if (busy) return;
        if (input.files && input.files.length) uploadFiles(input.files);
        input.value = "";
      });
    }
    if (cameraBtn) {
      cameraBtn.addEventListener("click", () => {
        if (busy) return;
        openInPageCamera();
      });
    }
    if (drop) {
      drop.addEventListener("dragover", (event) => {
        if (busy) return;
        event.preventDefault();
        drop.classList.add("is-drag");
      });
      drop.addEventListener("dragleave", () => drop.classList.remove("is-drag"));
      drop.addEventListener("drop", (event) => {
        event.preventDefault();
        drop.classList.remove("is-drag");
        if (busy) return;
        if (event.dataTransfer && event.dataTransfer.files) uploadFiles(event.dataTransfer.files);
      });
      drop.addEventListener("click", () => {
        if (busy || !input || input.disabled) return;
        input.click();
      });
    }
  }

  async function initBar() {
    const mount = document.querySelector("#activity-admin");
    if (!mount) return;

    mount.innerHTML = `
      <div class="activity-admin" data-admin-bar data-state="guest">
        <p class="activity-admin__who" data-admin-who hidden></p>
        <div class="activity-admin__actions">
          <button type="button" class="activity-admin__btn" data-admin-login>Đăng nhập GitHub</button>
          <button type="button" class="activity-admin__btn activity-admin__btn--primary" data-admin-manage hidden>Quản lý ảnh</button>
          <button type="button" class="activity-admin__btn activity-admin__btn--ghost" data-admin-logout hidden>Đăng xuất</button>
        </div>
        <p class="activity-admin__status" data-admin-status hidden></p>
      </div>
      <div class="activity-admin-panel" data-admin-panel hidden>
        <div class="activity-admin-panel__row">
          <label class="activity-admin-panel__label">Năm
            <select data-admin-year></select>
          </label>
        </div>
        <div class="activity-admin-drop" data-admin-drop tabindex="0" role="button" aria-label="Chọn ảnh từ thư viện hoặc file">
          Thư viện / File — bấm hoặc thả ảnh (có thể chọn nhiều)
          <input type="file" data-admin-file accept="image/*" multiple hidden>
        </div>
        <div class="activity-admin-panel__row activity-admin-panel__row--camera">
          <button type="button" class="activity-admin__btn activity-admin__btn--primary" data-admin-camera-btn>
            Chụp ảnh
          </button>
        </div>
        <p class="activity-admin__hint">Chụp ảnh mở camera trong trang (cho phép quyền Camera). Thư viện/File dùng ô phía trên.</p>
        <ul class="activity-admin-files" data-admin-files></ul>
      </div>
    `;

    mount.querySelector("[data-admin-login]").addEventListener("click", beginLogin);
    mount.querySelector("[data-admin-logout]").addEventListener("click", logout);
    mount.querySelector("[data-admin-manage]").addEventListener("click", openManage);
    bindPanel();

    let session = readSession();
    if (session) {
      try {
        session = await refreshPermissions(session);
        setStatus("");
      } catch (error) {
        clearSession();
        session = null;
        setStatus("Phiên hết hạn — đăng nhập lại.", true);
      }
    }
    updateChrome(session);
    window.dispatchEvent(new CustomEvent("mint-admin-change", { detail: session }));
  }

  window.MintAdmin = {
    getSession: readSession,
    clearSession,
    refreshPermissions,
    beginLogin,
    logout,
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initBar);
  } else {
    initBar();
  }
})();
