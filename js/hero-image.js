/**
 * Ảnh hero theo hướng cửa sổ:
 * - ngang (rộng > cao): R2 site/hero-landscape.webp, cạnh dài ≤ 2560
 * - đứng hoặc vuông: R2 site/hero-portrait.webp, cạnh dài ≤ 2800
 * Chưa có file hướng đó → ảnh hero cũ site/hero.webp, rồi img/hero.jpg.
 */
(function () {
  const HERO_SELECTOR = "[data-hero-image]";
  const STATIC_FALLBACK = "img/hero.jpg";
  const WEBP_QUALITY = 0.82;
  const MAX_EDGE = { landscape: 2560, portrait: 2800 };

  const previewBySlot = { landscape: null, portrait: null };
  let shownSlot = "";
  let loadToken = 0;

  function heroImg() {
    return document.querySelector(HERO_SELECTOR);
  }

  function currentSlot() {
    const vv = window.visualViewport;
    const w = vv && Number.isFinite(vv.width) ? vv.width : window.innerWidth;
    const h = vv && Number.isFinite(vv.height) ? vv.height : window.innerHeight;
    return w > h ? "landscape" : "portrait";
  }

  function maxEdge(slot) {
    return slot === "portrait" ? MAX_EDGE.portrait : MAX_EDGE.landscape;
  }

  function apiUrl(slot) {
    if (window.MintDataApi && typeof window.MintDataApi.mediaHeroUrl === "function") {
      return window.MintDataApi.mediaHeroUrl(slot) || "";
    }
    return "";
  }

  function revokeSlot(slot) {
    const url = previewBySlot[slot];
    if (!url) return;
    try {
      URL.revokeObjectURL(url);
    } catch (error) {
      /* ignore */
    }
    previewBySlot[slot] = null;
  }

  function clearPreviews() {
    revokeSlot("landscape");
    revokeSlot("portrait");
    return loadFromCf();
  }

  /** Gán src và chờ decode (tránh nháy / giữ kích thước ô). */
  async function setHeroSrc(src) {
    const img = heroImg();
    if (!img || !src) return false;
    img.src = src;
    if (img.decode) {
      try {
        await img.decode();
      } catch (error) {
        /* vẫn hiện nếu decode lỗi */
      }
    }
    return true;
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

  /** Nén WebP theo hướng. Ảnh nhỏ hơn mức trần thì giữ số pixel. */
  async function encodeFile(file, slot) {
    const edge = maxEdge(slot);
    const img = await loadImageFromFile(file);
    const w0 = img.naturalWidth || img.width;
    const h0 = img.naturalHeight || img.height;
    const scale = Math.min(1, edge / Math.max(w0, h0));
    const w = Math.max(1, Math.round(w0 * scale));
    const h = Math.max(1, Math.round(h0 * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0, w, h);
    const blob = await new Promise((resolve) => {
      let settled = false;
      const finish = (value) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        resolve(value);
      };
      const timer = window.setTimeout(() => finish(null), 90000);
      try {
        canvas.toBlob((b) => finish(b), "image/webp", WEBP_QUALITY);
      } catch (error) {
        finish(null);
      }
    });
    if (!blob) throw new Error("Trình duyệt không encode được WebP (thử ảnh nhỏ hơn hoặc JPG).");
    const buf = await blob.arrayBuffer();
    return new Uint8Array(buf);
  }

  /** Object URL từ blob đã xử lý. Chỉ đổi ảnh đang xem nếu đúng hướng màn hình. */
  async function applyFromBlob(blob, slot) {
    const useSlot = slot === "portrait" ? "portrait" : "landscape";
    if (!blob) return false;
    revokeSlot(useSlot);
    previewBySlot[useSlot] = URL.createObjectURL(blob);
    if (currentSlot() !== useSlot) return true;
    const token = ++loadToken;
    shownSlot = useSlot;
    if (token !== loadToken) return false;
    return setHeroSrc(previewBySlot[useSlot]);
  }

  /** URL API sau khi host đã lưu (cache-bust). */
  async function applyFromApi(slot) {
    const useSlot = slot === "portrait" || slot === "landscape" ? slot : currentSlot();
    revokeSlot(useSlot);
    if (currentSlot() !== useSlot) return true;
    const token = ++loadToken;
    shownSlot = useSlot;
    const base = apiUrl(useSlot);
    if (!base) return false;
    if (token !== loadToken) return false;
    return setHeroSrc(`${base}?t=${Date.now()}`);
  }

  async function headOk(url) {
    if (!url) return false;
    try {
      const res = await fetch(url, { method: "HEAD", cache: "no-store" });
      return res.ok;
    } catch (error) {
      return false;
    }
  }

  /** Lúc vào trang / xoay: ảnh đúng hướng, rồi hero cũ, rồi file tĩnh. */
  async function loadFromCf() {
    const token = ++loadToken;
    const img = heroImg();
    if (!img) return;
    const slot = currentSlot();
    shownSlot = slot;
    if (previewBySlot[slot]) {
      await setHeroSrc(previewBySlot[slot]);
      return;
    }
    const oriented = apiUrl(slot);
    if (oriented && (await headOk(oriented))) {
      if (token !== loadToken) return;
      await setHeroSrc(`${oriented}?t=${Date.now()}`);
      return;
    }
    if (token !== loadToken) return;
    const legacy = apiUrl();
    if (legacy && legacy !== oriented && (await headOk(legacy))) {
      if (token !== loadToken) return;
      await setHeroSrc(`${legacy}?t=${Date.now()}`);
      return;
    }
    if (token !== loadToken) return;
    const cur = img.getAttribute("src") || "";
    if (cur !== STATIC_FALLBACK && !cur.endsWith(`/${STATIC_FALLBACK}`)) {
      img.src = STATIC_FALLBACK;
    }
  }

  function onViewportChange() {
    if (currentSlot() === shownSlot) return;
    loadFromCf();
  }

  window.addEventListener("resize", onViewportChange);
  window.addEventListener("orientationchange", onViewportChange);
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", onViewportChange);
  }

  window.MintHeroImage = {
    loadFromCf,
    applyFromBlob,
    applyFromApi,
    clearPreviews,
    revokePreviewUrl: clearPreviews,
    encodeFile,
    slot: currentSlot,
    maxEdge,
    apiUrl,
    STATIC_FALLBACK,
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      loadFromCf();
    });
  } else {
    loadFromCf();
  }
})();
