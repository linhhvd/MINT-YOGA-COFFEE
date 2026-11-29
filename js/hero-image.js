/**
 * Ảnh hero: fallback `img/hero.jpg`; nếu R2 có thì `/api/media/hero`.
 * Admin sau bước xử lý (WebP) có thể đổi src ngay trên trang.
 */
(function () {
  const HERO_SELECTOR = "[data-hero-image]";
  const STATIC_FALLBACK = "img/hero.jpg";
  let previewObjectUrl = null;

  function heroImg() {
    return document.querySelector(HERO_SELECTOR);
  }

  function apiUrl() {
    if (window.MintDataApi && typeof window.MintDataApi.mediaHeroUrl === "function") {
      return window.MintDataApi.mediaHeroUrl() || "";
    }
    return "";
  }

  function revokePreviewUrl() {
    if (previewObjectUrl) {
      try {
        URL.revokeObjectURL(previewObjectUrl);
      } catch (error) {
        /* ignore */
      }
      previewObjectUrl = null;
    }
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

  /** Object URL từ blob đã xử lý — preview trước / trong lúc upload. */
  async function applyFromBlob(blob) {
    if (!blob) return false;
    revokePreviewUrl();
    previewObjectUrl = URL.createObjectURL(blob);
    return setHeroSrc(previewObjectUrl);
  }

  /** URL API sau khi host đã lưu (cache-bust). */
  async function applyFromApi() {
    const base = apiUrl();
    if (!base) return false;
    revokePreviewUrl();
    return setHeroSrc(`${base}?t=${Date.now()}`);
  }

  /** Lúc vào trang: HEAD R2 → GET; không có thì giữ/fallback static. */
  async function loadFromCf() {
    const img = heroImg();
    if (!img) return;
    const url = apiUrl();
    if (!url) {
      if (!img.getAttribute("src")) img.src = STATIC_FALLBACK;
      return;
    }
    try {
      const res = await fetch(url, { method: "HEAD", cache: "no-store" });
      if (res.ok) {
        revokePreviewUrl();
        await setHeroSrc(`${url}?t=${Date.now()}`);
        return;
      }
    } catch (error) {
      /* fallback */
    }
    if (!img.getAttribute("src")) img.src = STATIC_FALLBACK;
  }

  window.MintHeroImage = {
    loadFromCf,
    applyFromBlob,
    applyFromApi,
    revokePreviewUrl,
    apiUrl,
    STATIC_FALLBACK,
  };
})();