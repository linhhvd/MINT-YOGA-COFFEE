/**
 * Ảnh ô thư: nền xanh nằm trong CSS.
 * Ảnh nền CF chỉ khi cờ bật và file tải được.
 * Portrait CF chỉ khi cờ bật và file tải được; không thì bỏ khung.
 * Chưa có cờ: nền tắt, portrait bật (giữ chân dung cũ nếu tải được).
 */
(function () {
  const BG_NAME = "letter-bg.webp";
  const PORTRAIT_WEBP = "portrait.webp";
  const PORTRAIT_JPG = "Cô Thủy Tiên.jpg";

  const previewUrl = { background: "", portrait: "" };
  let paintToken = 0;

  function panel() {
    return document.querySelector(".intro__letter-panel");
  }

  function letterRoot() {
    return document.querySelector("[data-letter-root]");
  }

  function mediaUrl(name) {
    if (!window.MintDataApi || typeof window.MintDataApi.mediaIntroUrl !== "function") return "";
    const base = window.MintDataApi.mediaIntroUrl(name);
    if (!base) return "";
    return window.MintDataApi.cacheBust ? window.MintDataApi.cacheBust(base) : base;
  }

  function revokePreview(slot) {
    const url = previewUrl[slot];
    if (!url) return;
    try {
      URL.revokeObjectURL(url);
    } catch (error) {
      /* ignore */
    }
    previewUrl[slot] = "";
  }

  function blobUrl(slot, blob) {
    revokePreview(slot);
    if (!blob) return "";
    previewUrl[slot] = URL.createObjectURL(blob);
    return previewUrl[slot];
  }

  function portraitEl() {
    const root = letterRoot();
    if (!root) return null;
    return root.querySelector(".intro__portrait");
  }

  function ensurePortrait() {
    const existing = portraitEl();
    if (existing) return existing;
    const root = letterRoot();
    if (!root) return null;
    const img = document.createElement("img");
    img.className = "intro__portrait";
    img.alt = "Cô Thủy Tiên";
    img.width = 360;
    img.height = 477;
    img.decoding = "async";
    root.prepend(img);
    return img;
  }

  function hidePortrait() {
    const img = portraitEl();
    if (!img) return;
    img.classList.remove("is-on");
    img.removeAttribute("src");
  }

  function showPortrait(url) {
    const img = ensurePortrait();
    if (!img || !url) {
      hidePortrait();
      return Promise.resolve(false);
    }
    img.classList.remove("is-on");
    img.loading = "eager";
    return new Promise((resolve) => {
      img.onload = () => {
        img.classList.add("is-on");
        applyPortraitEdge(img.dataset.portraitEdge);
        resolve(true);
      };
      img.onerror = () => {
        img.classList.remove("is-on");
        img.removeAttribute("src");
        resolve(false);
      };
      img.src = url;
    });
  }

  function clearBackground() {
    const el = panel();
    if (!el) return;
    el.style.backgroundImage = "";
  }

  function showBackground(url) {
    const el = panel();
    if (!el || !url) {
      clearBackground();
      return Promise.resolve(false);
    }
    return new Promise((resolve) => {
      const probe = new Image();
      probe.onload = () => {
        el.style.backgroundImage = `url("${String(url).replace(/"/g, "%22")}")`;
        resolve(true);
      };
      probe.onerror = () => {
        el.style.backgroundImage = "";
        resolve(false);
      };
      probe.src = url;
    });
  }

  async function firstPortrait(urls) {
    for (const url of urls) {
      if (!url) continue;
      if (await showPortrait(url)) return true;
    }
    hidePortrait();
    return false;
  }

  function normalizeInk(value) {
    return value === "black" || value === "white" || value === "mint" ? value : "white";
  }

  function normalizeEdge(value) {
    return value === "border" || value === "none" || value === "blur" ? value : "blur";
  }

  function applyInk(ink) {
    const el = panel();
    if (!el) return;
    el.dataset.letterInk = normalizeInk(ink);
  }

  function applyPortraitEdge(edge) {
    const img = portraitEl();
    if (!img) return;
    img.dataset.portraitEdge = normalizeEdge(edge);
  }

  function flagsFromApi(data) {
    if (!data || typeof data !== "object") {
      return { background: false, portrait: true, ink: "white", edge: "blur" };
    }
    return {
      background: data.background === true,
      portrait: data.portrait !== false,
      ink: normalizeInk(data.ink),
      edge: normalizeEdge(data.edge),
    };
  }

  async function loadFlags() {
    try {
      if (!window.MintDataApi || typeof window.MintDataApi.introMedia !== "function") {
        return { background: false, portrait: true, ink: "white", edge: "blur" };
      }
      const data = await window.MintDataApi.introMedia();
      return flagsFromApi(data);
    } catch (error) {
      return { background: false, portrait: true, ink: "white", edge: "blur" };
    }
  }

  async function paint(flags, backgroundBlob, portraitBlob, token) {
    applyInk(flags && flags.ink);
    applyPortraitEdge(flags && flags.edge);
    const bgOn = Boolean(flags && flags.background);
    const portOn = Boolean(flags && flags.portrait);
    if (bgOn) {
      const url = backgroundBlob ? blobUrl("background", backgroundBlob) : mediaUrl(BG_NAME);
      if (token !== paintToken) return;
      const ok = await showBackground(url);
      if (token !== paintToken) return;
      if (!ok) clearBackground();
    } else {
      revokePreview("background");
      clearBackground();
    }
    if (!portOn) {
      revokePreview("portrait");
      hidePortrait();
      return;
    }
    if (portraitBlob) {
      const url = blobUrl("portrait", portraitBlob);
      if (token !== paintToken) return;
      const ok = await showPortrait(url);
      if (token !== paintToken) return;
      if (!ok) hidePortrait();
      return;
    }
    revokePreview("portrait");
    if (token !== paintToken) return;
    await firstPortrait([mediaUrl(PORTRAIT_WEBP), mediaUrl(PORTRAIT_JPG)]);
  }

  async function applySaved() {
    const token = ++paintToken;
    const flags = await loadFlags();
    if (token !== paintToken) return flags;
    await paint(flags, null, null, token);
    return flags;
  }

  async function preview(opts) {
    const token = ++paintToken;
    const flags = {
      background: Boolean(opts && opts.background),
      portrait: Boolean(opts && opts.portrait),
      ink: normalizeInk(opts && opts.ink),
      edge: normalizeEdge(opts && opts.edge),
    };
    await paint(
      flags,
      opts && opts.backgroundBlob ? opts.backgroundBlob : null,
      opts && opts.portraitBlob ? opts.portraitBlob : null,
      token
    );
  }

  window.MintIntroMedia = {
    applySaved,
    preview,
    flagsFromApi,
  };
})();
